// Given a viewport-coord rectangle drawn by the user, find the Lowest
// Common Ancestor (LCA) of the DOM elements that lie (mostly) inside it,
// then lift its outerHTML as the "fragment" to capture.
//
// All coordinates here are viewport-relative (matching getBoundingClientRect).

import type { FragmentType, PageRect } from '../lib/messaging/types';

/** Elements to never consider for candidacy (invisible or meta). */
const SKIP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK', 'TEMPLATE',
  'HEAD', 'HTML', 'BODY',
]);

/** Elements whose outerHTML is OK as a fragment root even if matched alone. */
const KEEP_SINGLETON_TAGS = new Set(['IMG', 'VIDEO', 'IFRAME', 'CANVAS', 'PICTURE']);

/** Must overlap at least this fraction of the element's own area to be a candidate. */
const OVERLAP_THRESHOLD = 0.5;

export interface FragmentExtractData {
  rootEl: HTMLElement;
  contentHtml: string;
  textContent: string;
  textLength: number;
  title: string;
  fragmentType: FragmentType;
  imageUrls: string[];
  lang: string | null;
  selectorPath: string;
}

export interface FragmentExtractError {
  kind: 'no-candidates' | 'selection-too-broad';
  message: string;
}

export type FragmentExtractResult =
  | { ok: true; data: FragmentExtractData }
  | { ok: false; error: FragmentExtractError };

/**
 * Main entry — turn a drag rectangle into a fragment root element.
 */
export function extractFromRect(rect: PageRect): FragmentExtractResult {
  const candidates = findCandidates(rect);
  if (candidates.length === 0) {
    return {
      ok: false,
      error: { kind: 'no-candidates', message: 'No element intersects the selection' },
    };
  }

  const lca = lowestCommonAncestor(candidates);
  if (!lca || isTooBroad(lca)) {
    return {
      ok: false,
      error: {
        kind: 'selection-too-broad',
        message: 'Selection is too wide — please drag a tighter region',
      },
    };
  }

  return {
    ok: true,
    data: {
      rootEl: lca,
      contentHtml: lca.outerHTML,
      textContent: (lca.textContent ?? '').trim(),
      textLength: (lca.textContent ?? '').trim().length,
      title: inferTitle(lca),
      fragmentType: inferFragmentType(lca),
      imageUrls: collectImgSrcs(lca),
      lang: document.documentElement.lang || null,
      selectorPath: buildSelectorPath(lca),
    },
  };
}

// ─── Candidate detection ───────────────────────────────────────────────────

export function findCandidates(rect: PageRect): HTMLElement[] {
  const all = document.querySelectorAll<HTMLElement>('*');
  const out: HTMLElement[] = [];
  for (const el of Array.from(all)) {
    if (SKIP_TAGS.has(el.tagName)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (overlapRatio(r, rect) >= OVERLAP_THRESHOLD) {
      out.push(el);
    }
  }
  return out;
}

function overlapRatio(elRect: DOMRect, selRect: PageRect): number {
  const ix1 = Math.max(elRect.left, selRect.x);
  const iy1 = Math.max(elRect.top, selRect.y);
  const ix2 = Math.min(elRect.right, selRect.x + selRect.width);
  const iy2 = Math.min(elRect.bottom, selRect.y + selRect.height);
  if (ix2 <= ix1 || iy2 <= iy1) return 0;
  const inter = (ix2 - ix1) * (iy2 - iy1);
  const own = elRect.width * elRect.height;
  return own === 0 ? 0 : inter / own;
}

// ─── Lowest Common Ancestor ────────────────────────────────────────────────

/**
 * Walk each element's ancestor chain from root downward, stop where they
 * diverge. Returns the deepest common ancestor element, or null if none.
 */
export function lowestCommonAncestor(elements: HTMLElement[]): HTMLElement | null {
  if (elements.length === 0) return null;
  if (elements.length === 1) {
    // A single candidate — if it's a media singleton keep it; otherwise
    // walk up one level to include its wrapper for richer context.
    const el = elements[0]!;
    if (KEEP_SINGLETON_TAGS.has(el.tagName)) return el;
    return (el.parentElement as HTMLElement | null) ?? el;
  }

  const chains = elements.map(ancestorChain);
  const minLen = Math.min(...chains.map((c) => c.length));
  let lca: HTMLElement | null = null;
  for (let i = 0; i < minLen; i++) {
    const nodeAtI = chains[0]![i];
    const allSame = chains.every((c) => c[i] === nodeAtI);
    if (!allSame) break;
    lca = nodeAtI ?? null;
  }
  return lca;
}

function ancestorChain(el: HTMLElement): HTMLElement[] {
  const chain: HTMLElement[] = [];
  let cur: HTMLElement | null = el;
  while (cur) {
    chain.unshift(cur);
    cur = cur.parentElement;
  }
  return chain;
}

function isTooBroad(el: HTMLElement): boolean {
  return el === document.documentElement || el === document.body;
}

// ─── Inference: title / fragmentType ───────────────────────────────────────

function inferTitle(el: HTMLElement): string {
  // Preference order: aria-label → first heading → img alt → textContent prefix
  const label = el.getAttribute('aria-label')?.trim();
  if (label) return label;

  const heading = el.querySelector('h1, h2, h3')?.textContent?.trim();
  if (heading) return heading;

  if (el.tagName === 'IMG') {
    const alt = (el as HTMLImageElement).alt?.trim();
    if (alt) return alt;
  }

  const text = (el.textContent ?? '').trim().replace(/\s+/g, ' ');
  if (text) return text.slice(0, 60);

  return 'Untitled fragment';
}

function inferFragmentType(el: HTMLElement): FragmentType {
  if (el.tagName === 'IMG' || el.tagName === 'PICTURE') return 'image';

  // Twitter/X tweets: article[data-testid=tweet] / article[role=article]
  if (
    el.matches?.('article[data-testid*="tweet"], article[role="article"], [role="article"]')
  ) {
    return 'element';
  }

  const hasNonTextChildren = Array.from(el.children).length > 0;
  const hasImages = el.querySelector('img, video, picture') !== null;

  if (!hasNonTextChildren) return 'text';
  if (hasImages) return 'mixed';
  return 'element';
}

// ─── Image URL collection (viewport-filtered, uses element attrs directly) ─

function collectImgSrcs(root: HTMLElement): string[] {
  const urls = new Set<string>();
  const imgs = root.querySelectorAll('img');
  imgs.forEach((img) => {
    const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
    if (src && /^https?:\/\//.test(src)) urls.add(src);
  });
  return Array.from(urls);
}

// ─── CSS selector path (best-effort, for future re-locate) ─────────────────

export function buildSelectorPath(el: HTMLElement): string {
  const parts: string[] = [];
  let cur: HTMLElement | null = el;
  while (cur && cur.tagName !== 'BODY' && cur.tagName !== 'HTML' && parts.length < 6) {
    const tag = cur.tagName.toLowerCase();
    const id = cur.id ? `#${cssEscape(cur.id)}` : '';
    const parent: HTMLElement | null = cur.parentElement;
    let indexPart = '';
    if (!id && parent) {
      const tagName = cur.tagName;
      const siblings: Element[] = Array.from(parent.children).filter(
        (c: Element) => c.tagName === tagName,
      );
      if (siblings.length > 1) {
        const idx = siblings.indexOf(cur as Element) + 1;
        indexPart = `:nth-of-type(${idx})`;
      }
    }
    parts.unshift(`${tag}${id}${indexPart}`);
    if (id) break; // stop at nearest id — that's enough
    cur = parent;
  }
  return parts.join(' > ');
}

function cssEscape(s: string): string {
  return s.replace(/([^a-zA-Z0-9_-])/g, '\\$1');
}
