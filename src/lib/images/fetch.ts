// Concurrently fetch images with timeout + content-type-based naming.
// SW fetch uses extension origin so most CORS rules don't apply.

import { pLimit } from '../util/concurrency';
import { describeError } from '../util/error';
import { sha256Hex, extFromContentType, pickFilename } from './hash';

export interface FetchedImage {
  originalUrl: string;
  bytes: ArrayBuffer;
  contentType: string;
  fullHash: string;
  filename: string;
  relativePath: string;
  /** Filled by the S3 upload step in pipeline when image hosting is on.
   *  When present, buildUrlMap uses it instead of relativePath, and the
   *  image is excluded from the GitHub commit. */
  hostingUrl?: string;
}

export interface FetchFailure {
  originalUrl: string;
  error: string;
}

export interface FetchOutcome {
  successes: FetchedImage[];
  failures: FetchFailure[];
}

export interface FetchOptions {
  concurrency: number;
  timeoutMs: number;
  onProgress?: (completed: number, total: number) => void;
}

export async function fetchAllImages(
  urls: string[],
  options: FetchOptions,
): Promise<FetchOutcome> {
  const limit = pLimit(options.concurrency);
  const usedFilenames = new Map<string, string>();
  const successes: FetchedImage[] = [];
  const failures: FetchFailure[] = [];
  let completed = 0;

  await Promise.all(
    urls.map((url) =>
      limit(async () => {
        try {
          const result = await fetchOne(url, options.timeoutMs, usedFilenames);
          successes.push(result);
        } catch (err) {
          failures.push({ originalUrl: url, error: describeError(err) });
        } finally {
          completed++;
          options.onProgress?.(completed, urls.length);
        }
      }),
    ),
  );

  return { successes, failures };
}

async function fetchOne(
  url: string,
  timeoutMs: number,
  used: Map<string, string>,
): Promise<FetchedImage> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal, credentials: 'omit' });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
    const bytes = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') ?? '';
    const fullHash = await sha256Hex(bytes);
    const ext = extFromContentType(contentType);
    const filename = pickFilename(fullHash, ext, used);
    return {
      originalUrl: url,
      bytes,
      contentType,
      fullHash,
      filename,
      relativePath: `images/${filename}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
