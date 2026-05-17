// High-level "enhance" entrypoints. Each function checks whether the
// corresponding feature is enabled and silently returns a non-ok result
// otherwise — callers fall back to the existing non-LLM path. We never
// throw: an LLM failure must not break capture/save.

import type { Settings } from '../../types/settings';
import { isLLMFeatureEnabled } from '../../types/settings';
import type { EnhanceResult } from './types';
import { createClient } from './client';
import {
  tagsSystemPrompt,
  tagsUserPrompt,
  summarySystemPrompt,
  summaryUserPrompt,
  sanitizeSummary,
  slugSystemPrompt,
  slugUserPrompt,
  sanitizeSlug,
  type SlugInput,
  formatMdSystemPrompt,
  formatMdUserPrompt,
  unwrapFencedMarkdown,
  type PromptLang,
} from './prompts';
import { parseTagsResponse } from './parsers';
import { LLMHttpError, LLMShapeError, LLMTimeoutError } from './client-openai';

const TAGS_EXCERPT_MAX = 2000;
const SUMMARY_EXCERPT_MAX = 3000;
const SUMMARY_MAX_TOKENS = 200;
const SLUG_MAX_TOKENS = 32;
const FORMAT_MD_INPUT_MAX = 8000;
const FORMAT_MD_MAX_TOKENS = 4096;
/** Reject formatted markdown shorter than this fraction of the input — the LLM lost content. */
const FORMAT_MD_MIN_RATIO = 0.8;

export interface ArticleSnippet {
  title: string;
  /** Plain-text excerpt of the article body. */
  excerpt: string;
}

export async function enhanceTags(
  article: ArticleSnippet,
  settings: Settings,
  lang: PromptLang,
): Promise<EnhanceResult<string[]>> {
  if (!isLLMFeatureEnabled(settings, 'tags')) {
    return { ok: false, reason: 'disabled' };
  }
  const client = createClient(settings.llm);
  if (!client) return { ok: false, reason: 'disabled' };

  const truncated = article.excerpt.slice(0, TAGS_EXCERPT_MAX);
  try {
    const raw = await client.complete({
      system: tagsSystemPrompt(lang, settings.llm?.customPrompts?.tags),
      user: tagsUserPrompt({ title: article.title, excerpt: truncated }, lang),
      maxTokens: 256,
      temperature: 0,
    });
    const tags = parseTagsResponse(raw);
    return { ok: true, value: tags };
  } catch (err) {
    return classifyEnhanceError(err);
  }
}

export async function enhanceSummary(
  article: ArticleSnippet,
  settings: Settings,
  lang: PromptLang,
): Promise<EnhanceResult<string>> {
  if (!isLLMFeatureEnabled(settings, 'summary')) {
    return { ok: false, reason: 'disabled' };
  }
  const client = createClient(settings.llm);
  if (!client) return { ok: false, reason: 'disabled' };

  const truncated = article.excerpt.slice(0, SUMMARY_EXCERPT_MAX);
  try {
    const raw = await client.complete({
      system: summarySystemPrompt(lang, settings.llm?.customPrompts?.summary),
      user: summaryUserPrompt({ title: article.title, excerpt: truncated }, lang),
      maxTokens: SUMMARY_MAX_TOKENS,
      temperature: 0.3,
    });
    const summary = sanitizeSummary(raw);
    if (!summary) return { ok: false, reason: 'parse', message: 'empty summary' };
    return { ok: true, value: summary };
  } catch (err) {
    return classifyEnhanceError(err);
  }
}

export async function enhanceSlug(
  input: SlugInput,
  settings: Settings,
  lang: PromptLang,
): Promise<EnhanceResult<string>> {
  if (!isLLMFeatureEnabled(settings, 'slug')) {
    return { ok: false, reason: 'disabled' };
  }
  const client = createClient(settings.llm);
  if (!client) return { ok: false, reason: 'disabled' };

  try {
    const raw = await client.complete({
      system: slugSystemPrompt(lang, settings.llm?.customPrompts?.slug),
      user: slugUserPrompt(input),
      maxTokens: SLUG_MAX_TOKENS,
      temperature: 0,
    });
    const slug = sanitizeSlug(raw);
    return { ok: true, value: slug };
  } catch (err) {
    return classifyEnhanceError(err);
  }
}

export async function enhanceFormatMarkdown(
  markdown: string,
  settings: Settings,
  lang: PromptLang,
): Promise<EnhanceResult<string>> {
  if (!isLLMFeatureEnabled(settings, 'formatMarkdown')) {
    return { ok: false, reason: 'disabled' };
  }
  const client = createClient(settings.llm);
  if (!client) return { ok: false, reason: 'disabled' };

  // Skip the round-trip on tiny inputs — nothing to clean.
  const trimmed = markdown.trim();
  if (trimmed.length < 200) return { ok: false, reason: 'disabled' };

  // Cap input so we don't blow up cost on huge articles.
  const input = trimmed.slice(0, FORMAT_MD_INPUT_MAX);
  try {
    const raw = await client.complete({
      system: formatMdSystemPrompt(lang, settings.llm?.customPrompts?.formatMarkdown),
      user: formatMdUserPrompt(input),
      maxTokens: FORMAT_MD_MAX_TOKENS,
      temperature: 0.2,
    });
    const cleaned = unwrapFencedMarkdown(raw).trim();
    if (!cleaned) return { ok: false, reason: 'parse', message: 'empty markdown' };

    // Sanity check: if the LLM cut significant content, distrust the result.
    if (cleaned.length < input.length * FORMAT_MD_MIN_RATIO) {
      return { ok: false, reason: 'parse', message: 'output too short — likely lost content' };
    }

    // If we truncated the input, append the untouched tail so we don't lose any.
    if (markdown.length > FORMAT_MD_INPUT_MAX) {
      const tail = markdown.slice(FORMAT_MD_INPUT_MAX);
      return { ok: true, value: `${cleaned}\n\n${tail}` };
    }
    return { ok: true, value: cleaned };
  } catch (err) {
    return classifyEnhanceError(err);
  }
}

function classifyEnhanceError<T>(err: unknown): EnhanceResult<T> {
  if (err instanceof LLMTimeoutError) return { ok: false, reason: 'timeout', message: err.message };
  if (err instanceof LLMHttpError) {
    if (err.status === 401 || err.status === 403) {
      return { ok: false, reason: 'auth', message: err.body };
    }
    return { ok: false, reason: 'http', message: `HTTP ${err.status}` };
  }
  if (err instanceof LLMShapeError) return { ok: false, reason: 'parse', message: err.message };
  if (err instanceof TypeError) return { ok: false, reason: 'network', message: err.message };
  if (err instanceof Error) {
    // Anything else thrown after a successful HTTP call is post-processing
    // (parser/sanitizer rejection) — treat as parse failure.
    return { ok: false, reason: 'parse', message: err.message };
  }
  return { ok: false, reason: 'unknown', message: String(err) };
}
