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
  | 'converting'
  | 'translating'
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

export type Request =
  | { type: 'CAPTURE_TAB' }
  | { type: 'EXTRACT' }
  | { type: 'SAVE_TO_GITHUB'; tags: string[]; slugTitle?: string };

export type Response<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export type CaptureResponse = Response<CapturedArticle>;
export type ExtractResponse = Response<ExtractedArticle>;
export type SaveResponse = Response<SaveResult>;
