// Turn a free-form title into a filesystem-safe kebab-case slug,
// then combine with a date prefix to form the article folder path.

import { toPinyin } from './pinyin';

const MAX_SLUG_LENGTH = 80;
const FALLBACK_PREFIX = 'untitled';

export function slugify(title: string): string {
  const pinyinized = toPinyin(title);
  const cleaned = pinyinized
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleaned) return fallbackSlug();
  return truncate(cleaned, MAX_SLUG_LENGTH);
}

export function buildArticlePath(title: string, date: Date = new Date()): string {
  const datePart = formatDate(date);
  const slug = slugify(title);
  return `articles/${datePart}-${slug}`;
}

/** Sibling of buildArticlePath for drag-selected fragment clips.
 *  Fragments land under clips/ so articles/ stays clean. */
export function buildClipPath(title: string, date: Date = new Date()): string {
  const datePart = formatDate(date);
  const slug = slugify(title);
  return `clips/${datePart}-${slug}`;
}

function truncate(slug: string, max: number): string {
  if (slug.length <= max) return slug;
  const cut = slug.slice(0, max);
  const lastHyphen = cut.lastIndexOf('-');
  if (lastHyphen > Math.floor(max * 0.7)) {
    return cut.slice(0, lastHyphen);
  }
  return cut;
}

function fallbackSlug(): string {
  const stamp = Date.now().toString(36);
  return `${FALLBACK_PREFIX}-${stamp}`;
}

function formatDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
