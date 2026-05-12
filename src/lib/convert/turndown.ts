import TurndownService from 'turndown';
import { strikethrough, taskListItems } from 'turndown-plugin-gfm';
import { parseHTML } from 'linkedom';
import { registerTableRule } from './table-rule';

let cached: TurndownService | null = null;

function getService(): TurndownService {
  if (cached) return cached;
  const service = new TurndownService({
    headingStyle: 'atx',
    codeBlockStyle: 'fenced',
    fence: '```',
    bulletListMarker: '-',
    emDelimiter: '_',
    strongDelimiter: '**',
    hr: '---',
    linkStyle: 'inlined',
    br: '  ',
  });
  service.use(strikethrough);
  service.use(taskListItems);
  registerTableRule(service);
  cached = service;
  return service;
}

export function parseContentHtml(html: string): Document {
  const wrapped = `<!DOCTYPE html><html><body>${html}</body></html>`;
  return parseHTML(wrapped).document as unknown as Document;
}

/** Tags whose textContent must NOT bleed into the markdown — turndown
 *  has no rule for them and would otherwise dump raw CSS / JS / SSR
 *  blobs into the output. Many SPAs inline `<style>` inside content
 *  containers, so this is a frequent source of garbage. */
const STRIP_TAGS = ['style', 'script', 'noscript', 'template', 'link', 'meta'];

function stripJunkElements(doc: Document): void {
  for (const tag of STRIP_TAGS) {
    doc.body.querySelectorAll(tag).forEach((el) => el.remove());
  }
}

export function documentToMarkdown(doc: Document): string {
  stripJunkElements(doc);
  try {
    const md = getService().turndown(doc.body as unknown as HTMLElement);
    return normalize(md);
  } catch (err) {
    console.error('[Magpie] turndown failed, falling back to plain text:', err);
    return normalize(doc.body.textContent ?? '');
  }
}

export function htmlToMarkdown(html: string): string {
  if (!html.trim()) return '';
  return documentToMarkdown(parseContentHtml(html));
}

function normalize(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
