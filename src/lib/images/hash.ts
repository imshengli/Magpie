// SHA-256 hashing + Content-Type → file extension inference.
// Uses Web Crypto (crypto.subtle), available in Service Worker context.

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

const TYPE_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
};

export function extFromContentType(contentType: string | null): string {
  if (!contentType) return 'bin';
  const type = contentType.split(';')[0]?.trim().toLowerCase();
  if (!type) return 'bin';
  return TYPE_TO_EXT[type] ?? 'bin';
}

// Allocate a unique filename inside one article. Same content (full hex) → same
// filename (dedup). Different content but 8-hex prefix collision → extend to 10/12.
export function pickFilename(
  fullHex: string,
  ext: string,
  used: Map<string, string>,
): string {
  for (const length of [8, 10, 12] as const) {
    const short = fullHex.slice(0, length);
    const existing = used.get(short);
    if (!existing) {
      used.set(short, fullHex);
      return `${short}.${ext}`;
    }
    if (existing === fullHex) {
      return `${short}.${ext}`;
    }
  }
  used.set(fullHex, fullHex);
  return `${fullHex}.${ext}`;
}
