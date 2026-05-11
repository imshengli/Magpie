import type {
  CaptureResponse,
  CapturedArticle,
  EnhanceLLMResponse,
  ExtractedArticle,
  ExtractResponse,
  ImageStats,
  ProgressEvent,
  ProgressStage,
  SaveResponse,
} from '../lib/messaging/types';
import { parseContentHtml, documentToMarkdown } from '../lib/convert/turndown';
import { buildFrontmatter } from '../lib/convert/frontmatter';
import { preprocessKatex } from '../lib/convert/katex';
import { fetchAllImages, type FetchedImage, type FetchOutcome } from '../lib/images/fetch';
import { rewriteImageSrc } from '../lib/images/rewrite';
import { uploadToS3 } from '../lib/images/upload-s3';
import { pLimit } from '../lib/util/concurrency';
import { describeError } from '../lib/util/error';
import { arrayBufferToBase64 } from '../lib/util/base64';
import { buildArticlePath } from '../lib/slug/sanitize';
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
  if (!isInjectable(tab.url)) {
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

  const tasks = collectEnabledTasks(settings, lang, article, markdown);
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

  for (const { kind, result } of results) {
    if (!result.ok) {
      if (result.reason !== 'disabled') {
        console.warn(`[Magpie] LLM ${kind} failed:`, result.reason, result.message);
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

  return { ok: true, data: { article: updated, slugTitle } };
}

// ─── enhanceLastCapture helpers ────────────────────────────────────────────

type EnhanceTaskKind = 'formatMarkdown' | 'summary' | 'tags' | 'slug';

interface EnhanceTask {
  kind: EnhanceTaskKind;
  run: () => Promise<{ ok: true; value: unknown } | { ok: false; reason: string; message?: string }>;
}

function collectEnabledTasks(
  settings: Settings,
  lang: 'zh' | 'en',
  article: CapturedArticle,
  markdown: string,
): EnhanceTask[] {
  const tasks: EnhanceTask[] = [];
  // Each task reads ONLY from the unmodified inputs (markdown, article)
  // so they can run concurrently without ordering dependencies.
  if (isLLMFeatureEnabled(settings, 'formatMarkdown')) {
    tasks.push({
      kind: 'formatMarkdown',
      run: () => enhanceFormatMarkdown(markdown, settings, lang),
    });
  }
  if (isLLMFeatureEnabled(settings, 'summary')) {
    tasks.push({
      kind: 'summary',
      run: () => enhanceSummary({ title: article.title, excerpt: markdown }, settings, lang),
    });
  }
  if (isLLMFeatureEnabled(settings, 'tags')) {
    tasks.push({
      kind: 'tags',
      run: () => enhanceTags(
        { title: article.title, excerpt: article.excerpt ?? markdown },
        settings,
        lang,
      ),
    });
  }
  if (isLLMFeatureEnabled(settings, 'slug')) {
    tasks.push({
      kind: 'slug',
      run: () => enhanceSlug(
        { title: article.title, summary: article.excerpt ?? undefined },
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

function isInjectable(url: string | undefined): boolean {
  if (!url) return false;
  return /^https?:/.test(url) || url.startsWith('file://');
}

async function sendExtract(tabId: number): Promise<ExtractResponse | undefined> {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: 'EXTRACT' });
  } catch (err) {
    console.warn('[Magpie] sendMessage failed:', err);
    return undefined;
  }
}
