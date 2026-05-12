import { Readability } from '@mozilla/readability';
import { collectImageUrls } from '../lib/extract/image-urls';
import { suggestTags } from '../lib/extract/tags';
import { describeError } from '../lib/util/error';
import type {
  ExtractedArticle,
  ExtractedFragment,
  ExtractResponse,
  Request,
  Response,
} from '../lib/messaging/types';
import { startSelectorMode } from './selector-ui';
import { extractFromRect } from './fragment-extract';
import { initI18n, t } from '../lib/i18n';

type FragmentInteractiveResponse = Response<ExtractedFragment | null>;

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse) => {
  if (msg?.type === 'PING_CONTENT_SCRIPT') {
    // Lightweight reachability probe — popup uses this to confirm the
    // content script is loaded BEFORE closing itself for fragment selection.
    sendResponse({ ok: true });
    return false;
  }
  if (msg?.type === 'EXTRACT') {
    extractArticle()
      .then((article) => sendResponse({ ok: true, data: article } satisfies ExtractResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] EXTRACT failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies ExtractResponse);
      });
    return true;
  }
  if (msg?.type === 'START_FRAGMENT_MODE') {
    runFragmentInteractive()
      .then((result) => sendResponse(result satisfies FragmentInteractiveResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] START_FRAGMENT_MODE failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies FragmentInteractiveResponse);
      });
    return true;
  }
  return false;
});

async function runFragmentInteractive(): Promise<FragmentInteractiveResponse> {
  // i18n must be ready before we mount the selector — labels live inside
  // the in-page UI and there's no second chance to localize them.
  await initI18n();
  const sel = await startSelectorMode({
    hint:     t('sel_hint'),
    confirm:  t('sel_confirm'),
    redo:     t('sel_redo'),
    cancel:   t('sel_cancel'),
    tooSmall: t('sel_too_small'),
    capturedToast: t('sel_captured_toast'),
  });
  if (!sel.ok) {
    // user cancelled — not an error, just no data
    return { ok: true, data: null };
  }
  const ext = extractFromRect(sel.rect);
  if (!ext.ok) {
    return { ok: false, error: ext.error.message };
  }
  const d = ext.data;
  const fragment: ExtractedFragment = {
    fragmentType: d.fragmentType,
    title: d.title,
    sourceUrl: location.href,
    capturedAt: new Date().toISOString(),
    contentHtml: d.contentHtml,
    textContent: d.textContent,
    textLength: d.textLength,
    imageUrls: d.imageUrls,
    lang: d.lang,
    quotedFromSelector: d.selectorPath,
  };
  return { ok: true, data: fragment };
}

async function extractArticle(): Promise<ExtractedArticle> {
  await waitForReady();
  try {
    return extractWithReadability();
  } catch (err) {
    console.warn('[Magpie] Readability failed, using plain-text fallback:', err);
    return extractPlainTextFallback();
  }
}

function extractWithReadability(): ExtractedArticle {
  const cloned = document.cloneNode(true) as Document;
  const reader = new Readability(cloned, { keepClasses: false });
  const parsed = reader.parse();
  if (!parsed?.content) {
    throw new Error('Readability returned no content');
  }
  const contentDoc = new DOMParser().parseFromString(parsed.content, 'text/html');
  const imageUrls = collectImageUrls(contentDoc, document.baseURI);
  const suggestedTags = suggestTags(document, location.href);
  return {
    title: parsed.title?.trim() || document.title || 'Untitled',
    byline: parsed.byline?.trim() ?? null,
    excerpt: parsed.excerpt?.trim().slice(0, 200) ?? null,
    contentHtml: parsed.content,
    textLength: parsed.length ?? 0,
    lang: parsed.lang ?? document.documentElement.lang ?? null,
    sourceUrl: location.href,
    capturedAt: new Date().toISOString(),
    imageUrls,
    suggestedTags,
  };
}

function extractPlainTextFallback(): ExtractedArticle {
  const root =
    document.querySelector('main') ??
    document.querySelector('article') ??
    document.body;
  const text = (root.textContent ?? '').trim();
  if (!text) throw new Error('页面没有可提取的内容');
  const html = text
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p.trim())}</p>`)
    .join('');
  return {
    title: document.title || 'Untitled',
    byline: null,
    excerpt: text.slice(0, 200),
    contentHtml: html,
    textLength: text.length,
    lang: document.documentElement.lang || null,
    sourceUrl: location.href,
    capturedAt: new Date().toISOString(),
    imageUrls: [],
    suggestedTags: suggestTags(document, location.href),
  };
}

async function waitForReady(): Promise<void> {
  if (document.readyState === 'complete') return;
  await new Promise<void>((resolve) => {
    window.addEventListener('load', () => resolve(), { once: true });
  });
  await new Promise((resolve) => setTimeout(resolve, 200));
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      default: return '&gt;';
    }
  });
}
