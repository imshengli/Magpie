import type {
  CaptureResponse,
  CapturedArticle,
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
import { describeError } from '../lib/util/error';
import { arrayBufferToBase64 } from '../lib/util/base64';
import { buildArticlePath } from '../lib/slug/sanitize';
import { getSettings } from '../lib/storage/settings';
import { isConfigured } from '../types/settings';
import { GitHubClient, describeGitHubError } from '../lib/github/client';
import { resolveAvailablePath } from '../lib/github/conflict';
import { commitFiles, type FileToCommit } from '../lib/github/git-data';
import { t } from '../lib/i18n';

const FETCH_CONCURRENCY = 6;
const FETCH_TIMEOUT_MS = 15_000;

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
  const imageFiles: FileToCommit[] = images.map((img) => ({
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

function buildUrlMap(successes: FetchedImage[]): Map<string, string> {
  return new Map(successes.map((s) => [s.originalUrl, s.relativePath]));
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
