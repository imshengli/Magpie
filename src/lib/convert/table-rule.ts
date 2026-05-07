// Custom table rule that does not rely on HTMLTableElement.rows.
// Uses querySelectorAll('tr') so it works with linkedom (which lacks the
// HTMLTableElement.rows getter that GFM's built-in table rule depends on).

import type TurndownService from 'turndown';

interface ElementLike {
  nodeName: string;
  textContent: string | null;
  children: ArrayLike<ElementLike>;
  querySelectorAll(selector: string): ArrayLike<ElementLike>;
}

export function registerTableRule(service: TurndownService): void {
  service.addRule('linkedom-table', {
    filter: (node) => node.nodeName === 'TABLE',
    replacement: (_content, node) => convertTable(node as unknown as ElementLike),
  });
}

function convertTable(table: ElementLike): string {
  const rows = toArray(table.querySelectorAll('tr'));
  if (rows.length === 0) return '';

  const firstRow = rows[0];
  if (!firstRow) return '';

  const headerCells = isHeadingRow(firstRow)
    ? cellsOf(firstRow)
    : cellsOf(firstRow).map(() => '');

  const bodyRows = isHeadingRow(firstRow) ? rows.slice(1) : rows;
  const body = bodyRows.map(cellsOf);

  const lines = [
    renderRow(headerCells),
    renderRow(headerCells.map(() => '---')),
    ...body.map(renderRow),
  ];
  return `\n\n${lines.join('\n')}\n\n`;
}

function isHeadingRow(row: ElementLike): boolean {
  const cells = toArray(row.children);
  return cells.length > 0 && cells.every((c) => c.nodeName === 'TH');
}

function cellsOf(row: ElementLike): string[] {
  return toArray(row.children).map((c) => normalizeCell(c.textContent ?? ''));
}

function normalizeCell(text: string): string {
  return text
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function renderRow(cells: string[]): string {
  return `| ${cells.join(' | ')} |`;
}

function toArray<T>(list: ArrayLike<T>): T[] {
  return Array.from(list as ArrayLike<T>);
}
