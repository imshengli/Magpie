import { Readability } from '@mozilla/readability';
import { collectImageUrls } from '../lib/extract/image-urls';
import { suggestTags } from '../lib/extract/tags';
import { describeError } from '../lib/util/error';
import type { ExtractedArticle, ExtractResponse, Request } from '../lib/messaging/types';

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse) => {
  if (msg?.type !== 'EXTRACT') return false;
  extractArticle()
    .then((article) => sendResponse({ ok: true, data: article } satisfies ExtractResponse))
    .catch((err: unknown) => {
      console.error('[Magpie] EXTRACT failed:', err);
      sendResponse({ ok: false, error: describeError(err) } satisfies ExtractResponse);
    });
  return true;
});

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
