import type { ExtractedArticle } from '../messaging/types';

export function buildFrontmatter(a: ExtractedArticle, tags: string[] = []): string {
  const lines = [
    '---',
    `title: ${quote(a.title)}`,
    `source_url: ${quote(a.sourceUrl)}`,
    `captured_at: ${a.capturedAt}`,
    `author: ${a.byline ? quote(a.byline) : 'null'}`,
    `excerpt: ${a.excerpt ? quote(a.excerpt) : 'null'}`,
    `tags: ${formatTags(tags)}`,
    '---',
  ];
  return lines.join('\n');
}

function formatTags(tags: string[]): string {
  if (tags.length === 0) return '[]';
  return `[${tags.map(quote).join(', ')}]`;
}

function quote(value: string): string {
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, ' ')
    .replace(/\r/g, '');
  return `"${escaped}"`;
}
