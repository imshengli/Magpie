import type {
  CaptureResponse,
  CapturedArticle,
  CapturedFragment,
  EnhanceLLMFragmentResponse,
  EnhanceLLMResponse,
  EnhanceLLMWarning,
  ExtractedArticle,
  ExtractedFragment,
  ExtractResponse,
  FragmentCaptureResponse,
  ImageStats,
  ProgressEvent,
  ProgressStage,
  SaveResponse,
} from '../lib/messaging/types';
import { parseContentHtml, documentToMarkdown } from '../lib/convert/turndown';
import { buildFrontmatter, buildFragmentFrontmatter } from '../lib/convert/frontmatter';
import { preprocessKatex } from '../lib/convert/katex';
import { fetchAllImages, type FetchedImage, type FetchOutcome } from '../lib/images/fetch';
import { rewriteImageSrc } from '../lib/images/rewrite';
import { uploadToS3 } from '../lib/images/upload-s3';
import { pLimit } from '../lib/util/concurrency';
import { describeError } from '../lib/util/error';
import { arrayBufferToBase64 } from '../lib/util/base64';
import { isInjectableUrl } from '../lib/util/url';
import { buildArticlePath, buildClipPath } from '../lib/slug/sanitize';
import { getSettings } from '../lib/storage/settings';
import {
  isConfigured,
  isLLMEnabled,
  isLLMFeatureEnabled,
  isS3HostingEnabled,
  type Settings,
} from '../types/settings';
import { GitHubClient, describeGitHubError } from '../lib/github/client';
import { resolveAvailablePath } from '../lib/github/conflict';
import { commitFiles, type FileToCommit } from '../lib/github/git-data';
import {
  enhanceFormatMarkdown,
  enhanceSlug,
  enhanceSummary,
  enhanceTags,
} from '../lib/llm/enhance';
import { getActiveLang, t } from '../lib/i18n';

const FETCH_CONCURRENCY = 6;
const FETCH_TIMEOUT_MS = 15_000;
const UPLOAD_CONCURRENCY = 4;

interface CaptureCache {
  article: CapturedArticle;
  images: FetchedImage[];
}
let lastCapture: CaptureCache | null = null;

interface FragmentCache {
  fragment: CapturedFragment;
  images: FetchedImage[];
}
let lastFragment: FragmentCache | null = null;

function reportProgress(stage: ProgressStage, current?: number, total?: number): void {
  const event: ProgressEvent = { type: 'PROGRESS', stage };
  if (current !== undefined) event.current = current;
  if (total !== undefined) event.total = total;
  void chrome.runtime.sendMessage(event).catch(() => {
    /* no listener — fine */
  });
}

export async function captureActiveTab(): Promise<CaptureResponse> {
  const tab = await getActiveTab();
  if (!tab?.id) return { ok: false, error: t('err_no_active_tab') };
  if (!isInjectableUrl(tab.url)) {
    return { ok: false, error: t('err_not_injectable', [tab.url ?? '?']) };
  }

  reportProgress('extracting');
  const extractResponse = await sendExtract(tab.id);
  if (!extractResponse) {
    return { ok: false, error: t('err_no_response') };
  }
  if (!extractResponse.ok) return extractResponse;

  try {
    const { article, images } = await processArticle(extractResponse.data);
    lastCapture = { article, images };
    console.log('[Magpie] captured:', article);
    return { ok: true, data: article };
  } catch (err) {
    console.error('[Magpie] processArticle failed:', err);
    return { ok: false, error: t('err_process_failed', [describeError(err)]) };
  }
}

export async function saveLastCapture(
  tags: string[],
  slugTitle?: string,
): Promise<SaveResponse> {
  if (!lastCapture) return { ok: false, error: t('err_capture_first') };
  const settings = await getSettings();
  if (!isConfigured(settings)) {
    return { ok: false, error: t('err_configure_first') };
  }

  const { article, images } = lastCapture;
  const client = new GitHubClient(settings);

  try {
    reportProgress('resolving_path');
    const basePath = buildArticlePath(slugTitle ?? article.title);
    const folderPath = await resolveAvailablePath(client, basePath, settings.branch);
    const finalDocument = renderDocument(article, tags);
    const files = buildFiles(folderPath, finalDocument, images);

    reportProgress('uploading_blobs', 0, files.length);
    const result = await commitFiles(
      client,
      settings.branch,
      `chore(article): ${article.title}`,
      files,
      {
        onBlobUploaded: (uploaded, total) =>
          reportProgress('uploading_blobs', uploaded, total),
        onStage: (stage) => reportProgress(stage),
      },
    );

    return {
      ok: true,
      data: {
        folderPath,
        commitSha: result.commitSha,
        htmlUrl: result.htmlUrl,
        filesCommitted: result.filesCommitted,
        imagesIncluded: images.length,
      },
    };
  } catch (err) {
    console.error('[Magpie] saveLastCapture failed:', err);
    return { ok: false, error: t('err_save_failed', [describeGitHubError(err)]) };
  }
}

function renderDocument(article: CapturedArticle, tags: string[]): string {
  const frontmatter = buildFrontmatter(article, tags);
  return `${frontmatter}\n\n${article.markdown}\n`;
}

function buildFiles(
  folderPath: string,
  document: string,
  images: FetchedImage[],
): FileToCommit[] {
  const indexFile: FileToCommit = {
    path: `${folderPath}/index.md`,
    encoding: 'utf-8',
    content: document,
  };
  // Only commit images that did NOT make it to external hosting.
  // hostingUrl-marked images live on the user's S3/CDN now.
  const localImages = images.filter((img) => !img.hostingUrl);
  const imageFiles: FileToCommit[] = localImages.map((img) => ({
    path: `${folderPath}/${img.relativePath}`,
    encoding: 'base64',
    content: arrayBufferToBase64(img.bytes),
  }));
  return [indexFile, ...imageFiles];
}

async function processArticle(
  article: ExtractedArticle,
): Promise<{ article: CapturedArticle; images: FetchedImage[] }> {
  reportProgress('fetching_images', 0, article.imageUrls.length);
  const outcome = await fetchAllImages(article.imageUrls, {
    concurrency: FETCH_CONCURRENCY,
    timeoutMs: FETCH_TIMEOUT_MS,
    onProgress: (completed, total) => reportProgress('fetching_images', completed, total),
  });

  // Optional: upload images to external hosting (S3-compatible) so the
  // GitHub commit only has to carry markdown. Failed uploads silently
  // fall back to in-repo storage — capture must NEVER break.
  const settings = await getSettings();
  if (isS3HostingEnabled(settings) && outcome.successes.length > 0) {
    await uploadImagesToHosting(outcome.successes, settings);
  }

  reportProgress('converting');
  const doc = parseContentHtml(article.contentHtml);
  preprocessKatex(doc);
  const urlMap = buildUrlMap(outcome.successes);
  rewriteImageSrc(doc, urlMap, article.sourceUrl);

  const markdown = documentToMarkdown(doc);
  const tags = article.suggestedTags;
  const frontmatter = buildFrontmatter(article, tags);
  const document = `${frontmatter}\n\n${markdown}\n`;

  const captured: CapturedArticle = {
    ...article,
    markdown,
    frontmatter,
    document,
    tags,
    imageStats: buildStats(outcome),
  };
  return { article: captured, images: outcome.successes };
}

/**
 * Run the full LLM enhancement chain over `lastCapture`. Each task is gated
 * on its own feature flag and silently skipped (or fails open) — never
 * throws. The mutated CapturedArticle is written back into `lastCapture` so
 * a subsequent saveLastCapture sees the LLM-enriched version.
 *
 * Returns the updated article (so popup can refresh its preview/tags) plus
 * the LLM-generated slug if the slug feature ran.
 */
export async function enhanceLastCapture(): Promise<EnhanceLLMResponse> {
  if (!lastCapture) return { ok: false, error: t('err_capture_first') };

  const settings = await getSettings();
  if (!isLLMEnabled(settings)) {
    return { ok: false, error: t('err_llm_not_enabled') };
  }

  const lang = (await getActiveLang()) === 'zh_CN' ? 'zh' : 'en';
  const article = lastCapture.article;

  let markdown = article.markdown;
  let excerpt = article.excerpt;
  let tags = article.tags;
  let slugTitle: string | undefined;

  // ─── Run all enabled tasks concurrently ────────────────────────────────
  //
  // Originally these ran serially, with each step using the previous step's
  // output (e.g. tags consumed the LLM summary). Switching to Promise.all
  // costs that downstream signal — slug now reads article.excerpt
  // (Readability) instead of the LLM summary, tags reads markdown instead
  // of the LLM-cleaned markdown — but cuts total wall time from
  // sum(4 calls) to max(4 calls). The quality hit is small in practice;
  // the latency win is large (≈ 50-70% on typical cases).

  const tasks = collectEnabledTasks(settings, lang, {
    title: article.title,
    excerpt: article.excerpt,
    markdown,
  });
  const total = tasks.length;
  let completed = 0;

  if (total > 0) reportProgress('llm_processing', 0, total);

  const tracked = tasks.map((t) =>
    t.run().then((r) => {
      completed++;
      reportProgress('llm_processing', completed, total);
      return { kind: t.kind, result: r };
    }),
  );
  const results = await Promise.all(tracked);
  const warnings: EnhanceLLMWarning[] = [];

  for (const { kind, result } of results) {
    if (!result.ok) {
      if (result.reason !== 'disabled') {
        console.warn(`[Magpie] LLM ${kind} failed:`, result.reason, result.message);
        warnings.push({ kind, message: result.message ?? result.reason });
      }
      continue;
    }
    if (kind === 'formatMarkdown') markdown  = result.value as string;
    else if (kind === 'summary')   excerpt   = result.value as string;
    else if (kind === 'tags')      tags      = result.value as string[];
    else if (kind === 'slug')      slugTitle = result.value as string;
  }

  // Rebuild frontmatter & document with LLM-enriched values.
  const articleWithLLM: ExtractedArticle = { ...article, excerpt };
  const frontmatter = buildFrontmatter(articleWithLLM, tags);
  const document = `${frontmatter}\n\n${markdown}\n`;

  const updated: CapturedArticle = {
    ...articleWithLLM,
    markdown,
    frontmatter,
    document,
    tags,
    imageStats: article.imageStats,
  };
  lastCapture = { ...lastCapture, article: updated };

  return { ok: true, data: { article: updated, slugTitle, warnings } };
}

/**
 * Fragment counterpart of {@link enhanceLastCapture}. Runs the same LLM
 * task chain over `lastFragment` and writes the enriched version back so a
 * subsequent saveLastFragment uses it.
 */
export async function enhanceLastFragment(): Promise<EnhanceLLMFragmentResponse> {
  if (!lastFragment) return { ok: false, error: t('err_capture_first') };
  const settings = await getSettings();
  if (!isLLMEnabled(settings)) {
    return { ok: false, error: t('err_llm_not_enabled') };
  }

  const lang = (await getActiveLang()) === 'zh_CN' ? 'zh' : 'en';
  const fragment = lastFragment.fragment;

  let markdown = fragment.markdown;
  let excerpt = fragment.excerpt;
  let tags = fragment.tags;
  let slugTitle: string | undefined;

  const tasks = collectEnabledTasks(settings, lang, {
    title: fragment.title,
    excerpt: fragment.excerpt,
    markdown,
  });
  const total = tasks.length;
  let completed = 0;
  if (total > 0) reportProgress('llm_processing', 0, total);

  const tracked = tasks.map((task) =>
    task.run().then((r) => {
      completed++;
      reportProgress('llm_processing', completed, total);
      return { kind: task.kind, result: r };
    }),
  );
  const results = await Promise.all(tracked);
  const warnings: EnhanceLLMWarning[] = [];

  for (const { kind, result } of results) {
    if (!result.ok) {
      if (result.reason !== 'disabled') {
        console.warn(`[Magpie] LLM ${kind} failed:`, result.reason, result.message);
        warnings.push({ kind, message: result.message ?? result.reason });
      }
      continue;
    }
    if (kind === 'formatMarkdown') markdown  = result.value as string;
    else if (kind === 'summary')   excerpt   = result.value as string;
    else if (kind === 'tags')      tags      = result.value as string[];
    else if (kind === 'slug')      slugTitle = result.value as string;
  }

  const frontmatter = buildFragmentFrontmatter(
    fragment.title,
    fragment.sourceUrl,
    fragment.capturedAt,
    fragment.fragmentType,
    tags,
    excerpt,
  );
  const document = `${frontmatter}\n\n> Clipped from [${fragment.sourceUrl}](${fragment.sourceUrl})\n\n${markdown}\n`;

  const updated: CapturedFragment = {
    ...fragment,
    markdown,
    frontmatter,
    document,
    tags,
    excerpt,
  };
  lastFragment = { ...lastFragment, fragment: updated };
  return { ok: true, data: { fragment: updated, slugTitle, warnings } };
}

// ─── enhanceLastCapture helpers ────────────────────────────────────────────

type EnhanceTaskKind = 'formatMarkdown' | 'summary' | 'tags' | 'slug';

interface EnhanceTask {
  kind: EnhanceTaskKind;
  run: () => Promise<{ ok: true; value: unknown } | { ok: false; reason: string; message?: string }>;
}

interface EnhanceInputs {
  title: string;
  excerpt: string | null;
  markdown: string;
}

function collectEnabledTasks(
  settings: Settings,
  lang: 'zh' | 'en',
  inputs: EnhanceInputs,
): EnhanceTask[] {
  const tasks: EnhanceTask[] = [];
  // Each task reads ONLY from the unmodified inputs so they can run
  // concurrently without ordering dependencies. Both article and fragment
  // captures funnel through here by adapting their fields to {title,
  // excerpt, markdown}.
  if (isLLMFeatureEnabled(settings, 'formatMarkdown')) {
    tasks.push({
      kind: 'formatMarkdown',
      run: () => enhanceFormatMarkdown(inputs.markdown, settings, lang),
    });
  }
  if (isLLMFeatureEnabled(settings, 'summary')) {
    tasks.push({
      kind: 'summary',
      run: () => enhanceSummary({ title: inputs.title, excerpt: inputs.markdown }, settings, lang),
    });
  }
  if (isLLMFeatureEnabled(settings, 'tags')) {
    tasks.push({
      kind: 'tags',
      run: () => enhanceTags(
        { title: inputs.title, excerpt: inputs.excerpt ?? inputs.markdown },
        settings,
        lang,
      ),
    });
  }
  if (isLLMFeatureEnabled(settings, 'slug')) {
    tasks.push({
      kind: 'slug',
      run: () => enhanceSlug(
        { title: inputs.title, summary: inputs.excerpt ?? undefined },
        settings,
        lang,
      ),
    });
  }
  return tasks;
}

function buildUrlMap(successes: FetchedImage[]): Map<string, string> {
  // hostingUrl wins when set (S3 upload succeeded), else the local
  // in-repo path (image gets committed via buildFiles).
  return new Map(successes.map((s) => [s.originalUrl, s.hostingUrl ?? s.relativePath]));
}

async function uploadImagesToHosting(
  images: FetchedImage[],
  settings: Settings,
): Promise<void> {
  const cfg = settings.imageHosting?.s3;
  if (!cfg) return;
  const total = images.length;
  const limit = pLimit(UPLOAD_CONCURRENCY);
  let completed = 0;
  // All images in this capture share one date prefix. Using local timezone
  // matches the article folder convention (articles/YYYY-MM-DD-...).
  const datePrefix = buildDatePrefix(new Date());
  reportProgress('uploading_to_hosting', 0, total);
  await Promise.all(
    images.map((img) =>
      limit(async () => {
        const key = `${datePrefix}/${img.filename}`;
        const result = await uploadToS3(
          key,
          img.bytes,
          img.contentType || 'application/octet-stream',
          cfg,
        );
        if (result.ok) {
          img.hostingUrl = result.url;
        } else {
          console.warn(
            '[Magpie] S3 upload failed, falling back to repo for',
            img.originalUrl,
            result.reason,
            result.message,
          );
        }
        completed++;
        reportProgress('uploading_to_hosting', completed, total);
      }),
    ),
  );
}

/** "YYYY/MM/DD" using the local timezone — matches article folder dates. */
function buildDatePrefix(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}/${mm}/${dd}`;
}

function buildStats(outcome: FetchOutcome): ImageStats {
  return {
    total: outcome.successes.length + outcome.failures.length,
    succeeded: outcome.successes.length,
    failed: outcome.failures.length,
    failedUrls: outcome.failures.map((f) => f.originalUrl),
  };
}

async function getActiveTab(): Promise<chrome.tabs.Tab | undefined> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function sendExtract(tabId: number): Promise<ExtractResponse | undefined> {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'EXTRACT' });
  } catch (err) {
    console.warn('[Magpie] sendMessage failed:', err);
    return undefined;
  }
}

// ─── Fragment capture flow ─────────────────────────────────────────────────
//
// Lifecycle: popup [Select content] → content script's selector UI →
// content returns ExtractedFragment → we processFragment → cache to
// lastFragment + chrome.notifications. User reopens popup → popup pulls
// the cached fragment via getLastFragment() → user reviews + saves via
// saveLastFragment().

/** Run the interactive selector in the active tab and process the result. */
export async function startFragmentCapture(): Promise<FragmentCaptureResponse> {
  const tab = await getActiveTab();
  if (!tab?.id) return { ok: false, error: t('err_no_active_tab') };
  if (!isInjectableUrl(tab.url)) {
    return { ok: false, error: t('err_not_injectable', [tab.url ?? '?']) };
  }

  let response;
  try {
    response = await chrome.tabs.sendMessage(tab.id, { type: 'START_FRAGMENT_MODE' });
  } catch (err) {
    return { ok: false, error: t('err_no_response') };
  }
  if (!response?.ok) {
    return { ok: false, error: response?.error ?? 'fragment selection failed' };
  }
  const fragment = response.data as ExtractedFragment | null;
  if (!fragment) {
    return { ok: false, error: 'cancelled' };
  }
  return processFragment(fragment);
}

async function processFragment(extracted: ExtractedFragment): Promise<FragmentCaptureResponse> {
  reportProgress('fetching_images', 0, extracted.imageUrls.length);
  const outcome = await fetchAllImages(extracted.imageUrls, {
    concurrency: FETCH_CONCURRENCY,
    timeoutMs: FETCH_TIMEOUT_MS,
    onProgress: (completed, total) => reportProgress('fetching_images', completed, total),
  });

  // Reuse the article's hosting upload path so fragments also benefit
  // from S3 hosting if the user has it on.
  const settings = await getSettings();
  if (isS3HostingEnabled(settings) && outcome.successes.length > 0) {
    await uploadImagesToHosting(outcome.successes, settings);
  }

  reportProgress('converting');
  const doc = parseContentHtml(extracted.contentHtml);
  preprocessKatex(doc);
  const urlMap = buildUrlMap(outcome.successes);
  rewriteImageSrc(doc, urlMap, extracted.sourceUrl);

  const markdown = documentToMarkdown(doc);
  const tags: string[] = []; // user-editable in popup; LLM enhance later
  // Fragments deliberately ship with no excerpt — a textContent.slice(0, 200)
  // of a hand-picked clip is usually noise (button labels, image alt text,
  // or just the first sentence which rarely captures intent). The user opts
  // into a real summary by running AI Boost, which writes a proper excerpt
  // via enhanceLastFragment. Until then frontmatter renders `excerpt: null`.
  const excerpt: string | null = null;
  const frontmatter = buildFragmentFrontmatter(
    extracted.title,
    extracted.sourceUrl,
    extracted.capturedAt,
    extracted.fragmentType,
    tags,
    excerpt,
  );
  const document = `${frontmatter}\n\n> Clipped from [${extracted.sourceUrl}](${extracted.sourceUrl})\n\n${markdown}\n`;

  const captured: CapturedFragment = {
    ...extracted,
    markdown,
    frontmatter,
    document,
    tags,
    excerpt,
    imageStats: buildStats(outcome),
  };
  lastFragment = { fragment: captured, images: outcome.successes };
  return { ok: true, data: captured };
}

export function getLastFragment(): CapturedFragment | null {
  return lastFragment?.fragment ?? null;
}

export async function saveLastFragment(
  tags: string[],
  slugTitle?: string,
): Promise<SaveResponse> {
  if (!lastFragment) return { ok: false, error: t('err_capture_first') };
  const settings = await getSettings();
  if (!isConfigured(settings)) {
    return { ok: false, error: t('err_configure_first') };
  }

  const { fragment, images } = lastFragment;
  const client = new GitHubClient(settings);

  try {
    reportProgress('resolving_path');
    const basePath = buildClipPath(slugTitle ?? fragment.title);
    const folderPath = await resolveAvailablePath(client, basePath, settings.branch);

    // Rebuild document with potentially edited tags. Excerpt is read from
    // the cached fragment so any LLM-generated summary survives the round-trip.
    const finalFrontmatter = buildFragmentFrontmatter(
      fragment.title,
      fragment.sourceUrl,
      fragment.capturedAt,
      fragment.fragmentType,
      tags,
      fragment.excerpt,
    );
    const finalDocument = `${finalFrontmatter}\n\n> Clipped from [${fragment.sourceUrl}](${fragment.sourceUrl})\n\n${fragment.markdown}\n`;
    const files = buildFiles(folderPath, finalDocument, images);

    reportProgress('uploading_blobs', 0, files.length);
    const result = await commitFiles(
      client,
      settings.branch,
      `chore(clip): ${fragment.title}`,
      files,
      {
        onBlobUploaded: (uploaded, total) =>
          reportProgress('uploading_blobs', uploaded, total),
        onStage: (stage) => reportProgress(stage),
      },
    );

    return {
      ok: true,
      data: {
        folderPath,
        commitSha: result.commitSha,
        htmlUrl: result.htmlUrl,
        filesCommitted: result.filesCommitted,
        imagesIncluded: images.length,
      },
    };
  } catch (err) {
    console.error('[Magpie] saveLastFragment failed:', err);
    return { ok: false, error: t('err_save_failed', [describeGitHubError(err)]) };
  }
}
