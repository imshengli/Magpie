// Prompt templates. Each task has a Chinese and an English variant; the
// caller picks based on the user's UI language preference. Few-shot
// examples are embedded in the system message so the assistant has a
// concrete shape to mimic.

export type PromptLang = 'zh' | 'en';

export interface PromptInput {
  title: string;
  /** Article body, already truncated by caller (tags ≤ 2000 chars). */
  excerpt: string;
}

export const TAGS_SYSTEM_ZH = `你是一个内容标签提取助手。给定文章标题和正文片段，输出 3-6 个标签，覆盖主题、技术栈、领域、人物等。

要求：
- 单个标签长度 ≤ 12 字符
- 优先使用中文（除非术语本身是英文，如 "React"、"LLM"）
- 不要输出 "文章"、"教程"、"分享" 等无信息量的元标签
- 严格输出 JSON 数组，不要任何额外文字、解释、代码块包裹

示例输出：["LLM", "Anthropic", "Claude", "API 设计", "上下文工程"]`;

export const TAGS_SYSTEM_EN = `You extract content tags from articles. Given a title and an excerpt, output 3-6 tags covering topic, tech stack, domain, and named entities.

Rules:
- Each tag ≤ 24 characters
- Prefer the article's primary language for tag wording
- Skip meta-tags like "article", "tutorial", "post"
- Output a JSON array ONLY — no prose, no code fences

Example output: ["LLM", "Anthropic", "Claude", "API design", "context engineering"]`;

export function tagsUserPrompt(input: PromptInput, lang: PromptLang): string {
  if (lang === 'zh') {
    return `标题：${input.title}\n\n正文（前 2000 字）：\n${input.excerpt}`;
  }
  return `Title: ${input.title}\n\nExcerpt (first 2000 chars):\n${input.excerpt}`;
}

export function tagsSystemPrompt(lang: PromptLang): string {
  return lang === 'zh' ? TAGS_SYSTEM_ZH : TAGS_SYSTEM_EN;
}

// ─── Summary ───────────────────────────────────────────────────────────────

export const SUMMARY_SYSTEM_ZH = `你是一个文章摘要助手。给定标题和正文，输出一句或两句话的摘要，让读者一眼知道这篇文章在讲什么、能学到什么。

要求：
- 总长度 ≤ 200 字
- 直接输出摘要本身，不要 "本文" / "这篇文章" 等引子
- 不要加引号、不要 markdown 格式、不要换行
- 输出语言用中文`;

export const SUMMARY_SYSTEM_EN = `You write one- to two-sentence article summaries that make a reader instantly understand what the piece is about and what they'll learn.

Rules:
- Total length ≤ 280 characters
- Skip filler openings like "This article" or "The author"
- No quotes, no markdown, no line breaks
- Output in English`;

export function summarySystemPrompt(lang: PromptLang): string {
  return lang === 'zh' ? SUMMARY_SYSTEM_ZH : SUMMARY_SYSTEM_EN;
}

export function summaryUserPrompt(input: PromptInput, lang: PromptLang): string {
  if (lang === 'zh') {
    return `标题：${input.title}\n\n正文（前 3000 字）：\n${input.excerpt}`;
  }
  return `Title: ${input.title}\n\nBody (first 3000 chars):\n${input.excerpt}`;
}

// ─── Slug ──────────────────────────────────────────────────────────────────
//
// Always English kebab-case regardless of UI language — the slug becomes
// a folder name in the user's repo, and ASCII paths travel best across
// systems and editors.

export const SLUG_SYSTEM = `You generate URL slugs for an article archiving system.

Given an article title (and optionally a one-sentence summary), output a single English slug capturing the core topic.

Strict rules:
- Lowercase ASCII letters, digits, and hyphens ONLY
- Word-separator: single hyphen
- No leading or trailing hyphens
- Length: 3-60 characters
- Capture the topic, not generic words ("article", "post", "guide" are not topics by themselves)
- Output the slug ONLY — no quotes, no explanation, no markdown`;

export interface SlugInput {
  title: string;
  summary?: string;
}

export function slugSystemPrompt(_lang: PromptLang): string {
  // Slug prompt is always English; the model needs to translate non-English titles.
  return SLUG_SYSTEM;
}

export function slugUserPrompt(input: SlugInput): string {
  const lines = [`Title: ${input.title}`];
  if (input.summary) lines.push(`Summary: ${input.summary}`);
  return lines.join('\n');
}

/** Force the model output into our slug character set; throws on empty result. */
export function sanitizeSlug(raw: string): string {
  // Take only the first non-empty line — strip any stray prose.
  const firstLine = raw.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  // Drop wrapping quotes / backticks
  const noQuotes = firstLine.replace(/^[`'"\s]+|[`'"\s]+$/g, '');
  const cleaned = noQuotes
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  // Trim to 60 chars at a hyphen boundary if possible
  let out = cleaned;
  if (out.length > 60) {
    const cut = out.slice(0, 60);
    const lastHyphen = cut.lastIndexOf('-');
    out = lastHyphen > 30 ? cut.slice(0, lastHyphen) : cut;
  }
  if (out.length < 3) throw new Error('slug too short after sanitize');
  return out;
}

// ─── Markdown formatting ───────────────────────────────────────────────────
//
// Cleans up the structural junk that webpages sometimes leave behind in
// the converted markdown. The system prompt is fierce about not adding
// or removing content — the caller does an additional length sanity check.

export const FORMAT_MD_SYSTEM_ZH = `你是一个 Markdown 格式整理助手。给定从网页转换得到的 markdown，输出整理后的版本。

唯一目标：让 markdown 在编辑器里看起来工整。

允许做的事：
- 修复表格断行 / 列对齐
- 修复列表缩进 / 嵌套
- 删除多余空行（连续 3 个以上压成 2 个）
- 删除残留的 HTML 标签 / 占位符 / 装饰字符
- 修复链接和图片的 markdown 语法

绝对禁止：
- 添加任何原文没有的内容、标题、解释、总结
- 删除任何段落、句子、代码块（即使你认为它们冗余）
- 改写句子或翻译
- 改变段落顺序
- 加你自己的评论

直接输出整理后的 markdown 全文，不要任何前后缀文字、不要代码块包裹。`;

export const FORMAT_MD_SYSTEM_EN = `You clean up the structural noise that webpage-to-markdown conversion leaves behind.

Your ONLY job: make the markdown look tidy in an editor.

You MAY:
- Fix broken tables / column alignment
- Fix list indentation / nesting
- Collapse 3+ blank lines into 2
- Strip leftover HTML tags, decorative characters, placeholders
- Fix broken link/image markdown syntax

You MUST NOT:
- Add anything not in the original (headings, summaries, commentary)
- Remove any paragraph, sentence, or code block, even if you think it's redundant
- Rewrite, translate, or rephrase any sentence
- Reorder paragraphs
- Add your own comments

Output the cleaned markdown ONLY — no preface, no trailing text, no fenced code wrapper.`;

export function formatMdSystemPrompt(lang: PromptLang): string {
  return lang === 'zh' ? FORMAT_MD_SYSTEM_ZH : FORMAT_MD_SYSTEM_EN;
}

export function formatMdUserPrompt(markdown: string): string {
  return markdown;
}

/** Strip an outer ```...``` fence the LLM occasionally wraps despite instructions. */
export function unwrapFencedMarkdown(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:markdown|md)?\n([\s\S]*?)\n```$/.exec(trimmed);
  return fenceMatch ? (fenceMatch[1] ?? trimmed) : trimmed;
}

// Cleanup: strip leading/trailing quotes the LLM sometimes wraps the
// summary in despite the system prompt asking otherwise.
export function sanitizeSummary(raw: string): string {
  let s = raw.trim();
  // Drop wrapping quotes if both ends match
  const pairs: Array<[string, string]> = [['"', '"'], ['"', '"'], ['「', '」'], ['"', '"'], ["'", "'"]];
  for (const [open, close] of pairs) {
    if (s.startsWith(open) && s.endsWith(close) && s.length > 1) {
      s = s.slice(open.length, -close.length).trim();
      break;
    }
  }
  // Collapse internal whitespace runs (incl. accidental newlines) to single space
  s = s.replace(/\s+/g, ' ').trim();
  return s;
}
