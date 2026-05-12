export interface ExtractedArticle {
  title: string;
  byline: string | null;
  excerpt: string | null;
  contentHtml: string;
  textLength: number;
  lang: string | null;
  sourceUrl: string;
  capturedAt: string;
  imageUrls: string[];
  suggestedTags: string[];
}

export interface ImageStats {
  total: number;
  succeeded: number;
  failed: number;
  failedUrls: string[];
}

export interface CapturedArticle extends ExtractedArticle {
  markdown: string;
  frontmatter: string;
  document: string;
  tags: string[];
  imageStats: ImageStats;
}

export interface SaveResult {
  folderPath: string;
  commitSha: string;
  htmlUrl: string;
  filesCommitted: number;
  imagesIncluded: number;
}

export type ProgressStage =
  | 'extracting'
  | 'fetching_images'
  | 'uploading_to_hosting'
  | 'converting'
  | 'llm_processing'
  | 'llm_format_md'
  | 'llm_summary'
  | 'llm_tags'
  | 'translating'
  | 'llm_slug'
  | 'resolving_path'
  | 'uploading_blobs'
  | 'creating_tree'
  | 'creating_commit'
  | 'updating_ref';

export interface ProgressEvent {
  type: 'PROGRESS';
  stage: ProgressStage;
  current?: number;
  total?: number;
}

// ─── Fragment (drag-select clip) ──────────────────────────────────────────

export type FragmentType = 'text' | 'image' | 'element' | 'mixed';

export interface PageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ExtractedFragment {
  fragmentType: FragmentType;
  title: string;
  sourceUrl: string;
  capturedAt: string;
  contentHtml: string;
  textContent: string;
  textLength: number;
  imageUrls: string[];
  lang: string | null;
  /** Approximate DOM selector path to the LCA root — useful for future re-locate. */
  quotedFromSelector?: string;
}

export interface CapturedFragment extends ExtractedFragment {
  markdown: string;
  frontmatter: string;
  document: string;
  tags: string[];
  imageStats: ImageStats;
  /** Frontmatter excerpt — initialized from textContent slice, may be
   *  overwritten by the LLM summary task during enhanceLastFragment. */
  excerpt: string | null;
}

export type Request =
  | { type: 'CAPTURE_TAB' }
  | { type: 'EXTRACT' }
  | { type: 'ENHANCE_LLM' }
  | { type: 'SAVE_TO_GITHUB'; tags: string[]; slugTitle?: string }
  // ─ fragment clip flow ─
  | { type: 'PING_CONTENT_SCRIPT' }
  | { type: 'START_FRAGMENT_MODE' }
  | { type: 'EXTRACT_FRAGMENT'; rect: PageRect; html: string; sourceUrl: string; lang: string | null; selectorPath?: string }
  | { type: 'GET_LAST_FRAGMENT' }
  | { type: 'ENHANCE_LLM_FRAGMENT' }
  | { type: 'SAVE_FRAGMENT_TO_GITHUB'; tags: string[]; slugTitle?: string };

export type Response<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/** Per-task LLM failure surfaced to the user. The overall enhance call still
 *  resolves OK so successful tasks keep their effect — warnings tell the user
 *  what didn't work without blocking them from saving. */
export interface EnhanceLLMWarning {
  kind: 'formatMarkdown' | 'summary' | 'tags' | 'slug';
  message: string;
}

export interface EnhanceLLMResult {
  /** The article after LLM updates (markdown / excerpt / frontmatter / tags). */
  article: CapturedArticle;
  /** The LLM-generated slug if the slug feature ran successfully. */
  slugTitle?: string;
  /** Tasks that failed (excluding disabled ones). Empty when everything ran clean. */
  warnings: EnhanceLLMWarning[];
}

export interface EnhanceLLMFragmentResult {
  /** The fragment after LLM updates (markdown / excerpt / frontmatter / tags). */
  fragment: CapturedFragment;
  /** The LLM-generated slug if the slug feature ran successfully. */
  slugTitle?: string;
  /** Tasks that failed (excluding disabled ones). Empty when everything ran clean. */
  warnings: EnhanceLLMWarning[];
}

export type CaptureResponse = Response<CapturedArticle>;
export type ExtractResponse = Response<ExtractedArticle>;
export type EnhanceLLMResponse = Response<EnhanceLLMResult>;
export type EnhanceLLMFragmentResponse = Response<EnhanceLLMFragmentResult>;
export type SaveResponse = Response<SaveResult>;
export type FragmentCaptureResponse = Response<CapturedFragment>;
export type FragmentLastResponse = Response<CapturedFragment | null>;
