// AWS Signature V4 — pure function implementation using Web Crypto API.
// Used to sign S3 PutObject requests directly from the browser, so users
// can plug in their own S3 / R2 / OSS / COS / MinIO endpoint without
// Magpie operating any backend. Their access keys live in chrome.storage.local
// (same trust model as the GitHub PAT).
//
// Reference: https://docs.aws.amazon.com/general/latest/gr/sigv4_signing.html

const ALGORITHM = 'AWS4-HMAC-SHA256';
const TERMINATOR = 'aws4_request';

export interface SignV4Input {
  method: string;
  /** Full URL including protocol, host, path, and optional query. */
  url: string;
  /** User-supplied headers. Host is derived from url and added automatically. */
  headers: Record<string, string>;
  /** Request body. ArrayBuffer for binary, string for text, undefined for empty. */
  payload: ArrayBuffer | string | undefined;
  region: string;
  service: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Override the wall clock — only for tests. */
  now?: Date;
}

export interface SignV4Output {
  /** Headers ready to send: includes Authorization, x-amz-date,
   *  x-amz-content-sha256, host. */
  headers: Record<string, string>;
}

export async function signRequestV4(input: SignV4Input): Promise<SignV4Output> {
  const url = new URL(input.url);
  const now = input.now ?? new Date();
  const { dateTime, date } = formatAmzDate(now);

  const payloadHash = await sha256Hex(input.payload ?? '');

  const allHeaders: Record<string, string> = {
    ...input.headers,
    host: url.host,
    'x-amz-date': dateTime,
    'x-amz-content-sha256': payloadHash,
  };

  const { canonical: canonicalHeaders, signed: signedHeaders } =
    buildCanonicalHeaders(allHeaders);

  const canonicalRequest = [
    input.method.toUpperCase(),
    canonicalUri(url.pathname),
    canonicalQueryString(url.searchParams),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${date}/${input.region}/${input.service}/${TERMINATOR}`;

  const stringToSign = [
    ALGORITHM,
    dateTime,
    credentialScope,
    await sha256Hex(canonicalRequest),
  ].join('\n');

  const signingKey = await deriveSigningKey(
    input.secretAccessKey,
    date,
    input.region,
    input.service,
  );
  const signature = toHex(await hmac(signingKey, stringToSign));

  const authorization =
    `${ALGORITHM} Credential=${input.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    headers: {
      ...allHeaders,
      Authorization: authorization,
    },
  };
}

// ─── Canonicalization helpers ──────────────────────────────────────────────

/** Each path segment URI-encoded individually; '/' is preserved. */
export function canonicalUri(pathname: string): string {
  if (!pathname || pathname === '/') return '/';
  return pathname
    .split('/')
    .map((segment) => awsUriEncode(segment, false))
    .join('/');
}

/** Query string with sorted keys + AWS-style URI encoding. */
export function canonicalQueryString(params: URLSearchParams): string {
  const pairs: Array<[string, string]> = [];
  params.forEach((value, key) => {
    pairs.push([awsUriEncode(key, true), awsUriEncode(value, true)]);
  });
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
  return pairs.map(([k, v]) => `${k}=${v}`).join('&');
}

/** Lowercase names, sorted, trimmed values, semicolon-joined signed list. */
export function buildCanonicalHeaders(
  headers: Record<string, string>,
): { canonical: string; signed: string } {
  const entries = Object.entries(headers).map(([k, v]) => {
    return [k.toLowerCase(), v.trim().replace(/\s+/g, ' ')] as [string, string];
  });
  entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const canonical = entries.map(([k, v]) => `${k}:${v}`).join('\n') + '\n';
  const signed = entries.map(([k]) => k).join(';');
  return { canonical, signed };
}

/** AWS variant of percent-encoding. Unreserved set = A-Z a-z 0-9 - _ . ~
 *  When encodeSlash=false, '/' stays literal (used in path segments).
 *  The browser's encodeURIComponent doesn't encode `!*'()` which AWS requires
 *  to be encoded — patch them manually. */
export function awsUriEncode(value: string, encodeSlash: boolean): string {
  let out = encodeURIComponent(value).replace(/[!*'()]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  if (!encodeSlash) out = out.replace(/%2F/g, '/');
  return out;
}

// ─── Crypto helpers ────────────────────────────────────────────────────────

export async function sha256Hex(data: ArrayBuffer | string): Promise<string> {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return toHex(digest);
}

async function hmac(key: ArrayBuffer | string, message: string): Promise<ArrayBuffer> {
  const keyBytes: ArrayBuffer =
    typeof key === 'string'
      ? toArrayBuffer(new TextEncoder().encode(key))
      : key;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, toArrayBuffer(new TextEncoder().encode(message)));
}

/** Copy a Uint8Array view into a fresh, owned ArrayBuffer.
 *  Avoids TS 5.x generics (Uint8Array<ArrayBufferLike>) leaking through to
 *  Web Crypto, which only accepts ArrayBuffer (not SharedArrayBuffer). */
function toArrayBuffer(view: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(view.byteLength);
  new Uint8Array(buf).set(view);
  return buf;
}

async function deriveSigningKey(
  secret: string,
  date: string,
  region: string,
  service: string,
): Promise<ArrayBuffer> {
  const kDate = await hmac(`AWS4${secret}`, date);
  const kRegion = await hmac(kDate, region);
  const kService = await hmac(kRegion, service);
  const kSigning = await hmac(kService, TERMINATOR);
  return kSigning;
}

export function toHex(bytes: ArrayBuffer): string {
  const view = new Uint8Array(bytes);
  let out = '';
  for (let i = 0; i < view.length; i++) {
    out += (view[i] ?? 0).toString(16).padStart(2, '0');
  }
  return out;
}

/** Returns { dateTime: '20231115T123456Z', date: '20231115' } in UTC. */
export function formatAmzDate(d: Date): { dateTime: string; date: string } {
  const pad = (n: number): string => n.toString().padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  const mm = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mi = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());
  const date = `${yyyy}${mm}${dd}`;
  return { date, dateTime: `${date}T${hh}${mi}${ss}Z` };
}
