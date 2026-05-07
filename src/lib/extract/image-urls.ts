// Collect absolute image URLs from a parsed Document.
// Handles src, srcset (picks largest), data-src (lazy load), and resolves relative paths.

const LAZY_ATTRS = ['data-src', 'data-original', 'data-lazy-src', 'data-actualsrc'];

export function collectImageUrls(doc: Document, baseUrl: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  doc.querySelectorAll('img').forEach((img) => {
    const url = bestUrl(img, baseUrl);
    if (!url || seen.has(url)) return;
    seen.add(url);
    result.push(url);
  });

  return result;
}

export function bestUrl(img: HTMLImageElement, baseUrl: string): string | null {
  const candidate =
    pickFromSrcset(img.getAttribute('srcset')) ?? readLazy(img) ?? img.getAttribute('src');
  if (!candidate) return null;
  return resolve(candidate, baseUrl);
}

function pickFromSrcset(srcset: string | null): string | null {
  if (!srcset) return null;
  const items = srcset
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const [url, descriptor] = part.split(/\s+/);
      const width = descriptor?.endsWith('w') ? parseInt(descriptor, 10) : 0;
      return { url: url ?? '', width };
    })
    .filter((item) => item.url);
  if (items.length === 0) return null;
  items.sort((a, b) => b.width - a.width);
  return items[0]?.url ?? null;
}

function readLazy(img: HTMLImageElement): string | null {
  for (const attr of LAZY_ATTRS) {
    const value = img.getAttribute(attr);
    if (value) return value;
  }
  return null;
}

function resolve(href: string, baseUrl: string): string | null {
  if (href.startsWith('data:')) return null;
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return null;
  }
}

export const LAZY_IMG_ATTRS = LAZY_ATTRS;
