// Suggest article tags from page metadata. Pure function — takes a Document
// and a URL string so it's testable without a real browser.
//
// Sources, in order of trust:
//   1. <meta property="article:tag">   (OpenGraph article tags)
//   2. <meta property="article:section">
//   3. Schema.org JSON-LD: keywords / articleSection
//   4. <meta name="keywords"> / <meta name="news_keywords">
//   5. Hostname → site tag (curated map)

const MAX_TAG_LENGTH = 40;
const MAX_TAGS = 8;

const SITE_TAG_MAP: Record<string, string> = {
  'github.com': 'github',
  'medium.com': 'medium',
  'dev.to': 'dev.to',
  'juejin.cn': '掘金',
  'zhihu.com': '知乎',
  'stackoverflow.com': 'stackoverflow',
  'developer.mozilla.org': 'mdn',
  'v2ex.com': 'v2ex',
  'segmentfault.com': 'segmentfault',
  'oschina.net': '开源中国',
  'infoq.cn': 'infoq',
  'bilibili.com': 'bilibili',
};

export function suggestTags(doc: Document, url: string): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  // 1 + 2: OpenGraph article meta
  collectMeta(doc, 'meta[property="article:tag"]', (raw) => addEach(raw, seen, ordered));
  collectMeta(doc, 'meta[property="article:section"]', (raw) => addEach(raw, seen, ordered));

  // 3: Schema.org JSON-LD
  doc.querySelectorAll('script[type="application/ld+json"]').forEach((script) => {
    const text = script.textContent;
    if (!text) return;
    try {
      walkJsonLd(JSON.parse(text), seen, ordered);
    } catch { /* invalid JSON, skip */ }
  });

  // 4: Standard keywords meta tags
  collectMeta(doc, 'meta[name="keywords"]', (raw) => addEach(raw, seen, ordered));
  collectMeta(doc, 'meta[name="news_keywords"]', (raw) => addEach(raw, seen, ordered));

  // 5: Site tag from hostname
  const siteTag = siteTagFromUrl(url);
  if (siteTag) addOne(siteTag, seen, ordered);

  return ordered.slice(0, MAX_TAGS);
}

function collectMeta(
  doc: Document,
  selector: string,
  cb: (raw: string) => void,
): void {
  doc.querySelectorAll(selector).forEach((el) => {
    const content = el.getAttribute('content');
    if (content) cb(content);
  });
}

function addEach(raw: string, seen: Set<string>, ordered: string[]): void {
  raw.split(/[,，;；|]/).forEach((part) => addOne(part, seen, ordered));
}

function addOne(raw: string, seen: Set<string>, ordered: string[]): void {
  const normalized = normalizeTag(raw);
  if (!normalized || seen.has(normalized)) return;
  seen.add(normalized);
  ordered.push(normalized);
}

export function normalizeTag(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_TAG_LENGTH) return null;
  if (!/[\p{L}\p{N}]/u.test(trimmed)) return null;
  const hasChinese = /[一-龥]/.test(trimmed);
  return hasChinese ? trimmed : trimmed.toLowerCase();
}

function siteTagFromUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return SITE_TAG_MAP[host] ?? null;
  } catch {
    return null;
  }
}

function walkJsonLd(data: unknown, seen: Set<string>, ordered: string[]): void {
  if (!data || typeof data !== 'object') return;
  if (Array.isArray(data)) {
    data.forEach((item) => walkJsonLd(item, seen, ordered));
    return;
  }
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (key === 'keywords' || key === 'articleSection') {
      if (typeof value === 'string') {
        addEach(value, seen, ordered);
      } else if (Array.isArray(value)) {
        value.forEach((t) => typeof t === 'string' && addOne(t, seen, ordered));
      }
    } else if (typeof value === 'object') {
      walkJsonLd(value, seen, ordered);
    }
  }
}
