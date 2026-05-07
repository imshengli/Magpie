// Convert mixed Chinese/English text to a space-separated pinyin string.
// Non-Chinese characters are kept as-is (consecutive run preserved).

import { pinyin } from 'pinyin-pro';

export function toPinyin(text: string): string {
  if (!text) return '';
  return pinyin(text, {
    toneType: 'none',
    type: 'string',
    nonZh: 'consecutive',
    separator: ' ',
  });
}
