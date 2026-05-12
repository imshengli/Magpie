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

/** Build frontmatter for a drag-selected fragment clip. Similar shape
 *  to articles but includes `fragment_type` and omits `author` (not
 *  reliably extractable from a sub-tree). */
export function buildFragmentFrontmatter(
  title: string,
  sourceUrl: string,
  capturedAt: string,
  fragmentType: string,
  tags: string[] = [],
  excerpt: string | null = null,
): string {
  const lines = [
    '---',
    `title: ${quote(title)}`,
    `source_url: ${quote(sourceUrl)}`,
    `captured_at: ${capturedAt}`,
    `fragment_type: ${quote(fragmentType)}`,
    `excerpt: ${excerpt ? quote(excerpt) : 'null'}`,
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
