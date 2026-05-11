// Upload an image to an S3-compatible bucket using path-style URLs.
// Path-style is universally supported by S3 / R2 / OSS / COS / MinIO /
// B2 / Wasabi etc.; virtual-hosted style would require per-provider
// detection. The user fills in a "base endpoint" (no bucket in host) and
// Magpie composes  <endpoint>/<bucket>/<pathPrefix><key>  for both upload
// PUT and the resulting public URL.

import type { S3HostingSettings } from '../../types/settings';
import { signRequestV4 } from './sign-s3';

export type S3UploadFailReason =
  | 'auth'      // 401/403
  | 'timeout'   // AbortError
  | 'network'   // TypeError (CORS / DNS / offline)
  | 'http'      // other non-2xx
  | 'unknown';

export type S3UploadResult =
  | { ok: true; url: string }
  | { ok: false; reason: S3UploadFailReason; status?: number; message: string };

const DEFAULT_TIMEOUT_MS = 30_000;
const TEST_KEY_PREFIX = 'magpie-connection-test-';
const TEST_PAYLOAD = 'Magpie connection test — safe to delete.';

/** Upload bytes to S3 under <pathPrefix><key>. Returns the public URL on success. */
export async function uploadToS3(
  key: string,
  bytes: ArrayBuffer,
  contentType: string,
  config: S3HostingSettings,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<S3UploadResult> {
  const fullKey = composeKey(config.pathPrefix, key);
  const putUrl = composePutUrl(config.endpoint, config.bucket, fullKey);

  let signed;
  try {
    signed = await signRequestV4({
      method: 'PUT',
      url: putUrl,
      headers: { 'Content-Type': contentType },
      payload: bytes,
      region: config.region,
      service: 's3',
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    });
  } catch (err) {
    return { ok: false, reason: 'unknown', message: describe(err) };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(putUrl, {
      method: 'PUT',
      headers: signed.headers,
      body: bytes,
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await safeText(res);
      const reason: S3UploadFailReason =
        res.status === 401 || res.status === 403 ? 'auth' : 'http';
      return { ok: false, reason, status: res.status, message: body || `HTTP ${res.status}` };
    }
    return { ok: true, url: composePublicUrl(config, fullKey) };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { ok: false, reason: 'timeout', message: 'request timed out' };
    }
    if (err instanceof TypeError) {
      return { ok: false, reason: 'network', message: err.message };
    }
    return { ok: false, reason: 'unknown', message: describe(err) };
  } finally {
    clearTimeout(timer);
  }
}

/** Cheap "are credentials + bucket writable" probe used by the test button. */
export async function testS3Connection(config: S3HostingSettings): Promise<S3UploadResult> {
  const key = `${TEST_KEY_PREFIX}${Date.now()}.txt`;
  const bytes = new TextEncoder().encode(TEST_PAYLOAD).buffer as ArrayBuffer;
  return uploadToS3(key, bytes, 'text/plain; charset=utf-8', config, 10_000);
}

// ─── URL composition ───────────────────────────────────────────────────────

/** Strip leading and trailing slashes from a path segment. */
function trimSlash(s: string): string {
  return s.replace(/^\/+|\/+$/g, '');
}

export function composeKey(pathPrefix: string | undefined, key: string): string {
  const prefix = pathPrefix ? trimSlash(pathPrefix) : '';
  const k = trimSlash(key);
  return prefix ? `${prefix}/${k}` : k;
}

export function composePutUrl(endpoint: string, bucket: string, fullKey: string): string {
  const base = endpoint.replace(/\/+$/, '');
  return `${base}/${trimSlash(bucket)}/${fullKey}`;
}

/** Public URL: prefer user-supplied publicUrlBase, otherwise derive from
 *  endpoint + bucket. publicUrlBase lets users put a CDN / custom domain
 *  in front of the bucket. */
export function composePublicUrl(config: S3HostingSettings, fullKey: string): string {
  const base = config.publicUrlBase?.trim()
    ? config.publicUrlBase.replace(/\/+$/, '')
    : `${config.endpoint.replace(/\/+$/, '')}/${trimSlash(config.bucket)}`;
  return `${base}/${fullKey}`;
}

// ─── helpers ───────────────────────────────────────────────────────────────

async function safeText(res: Response): Promise<string> {
  try { return await res.text(); } catch { return ''; }
}

function describe(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
