export type LLMProvider = 'openai' | 'anthropic';

export interface LLMFeatures {
  tags: boolean;
  summary: boolean;        // 阶段 2 启用
  slug: boolean;           // 阶段 3 启用
  formatMarkdown: boolean; // 阶段 3 启用
}

export interface LLMCustomPrompts {
  tags?: string;
  summary?: string;
  slug?: string;
  formatMarkdown?: string;
}

export interface LLMSettings {
  enabled: boolean;
  provider: LLMProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  features: LLMFeatures;
  customPrompts?: LLMCustomPrompts;
}

export const EMPTY_LLM_SETTINGS: LLMSettings = {
  enabled: false,
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  timeoutMs: 60000,
  features: {
    tags: false,
    summary: false,
    slug: false,
    formatMarkdown: false,
  },
};

// ─── Image hosting ─────────────────────────────────────────────────────────

export type ImageHostingProvider = 'github' | 's3';

export interface S3HostingSettings {
  /** Endpoint base URL, e.g. https://s3.amazonaws.com /
   *  https://<account>.r2.cloudflarestorage.com /
   *  https://oss-cn-hangzhou.aliyuncs.com */
  endpoint: string;
  /** AWS region or service-specific equivalent (use "auto" for R2). */
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  /** Optional key prefix, e.g. "magpie/" — keeps Magpie images grouped. */
  pathPrefix?: string;
  /** Optional override for the public URL base. If empty, derived from
   *  endpoint + bucket. Useful for custom domains / CDN in front of bucket. */
  publicUrlBase?: string;
}

export interface ImageHostingSettings {
  provider: ImageHostingProvider;
  s3?: S3HostingSettings;
}

export const EMPTY_S3_HOSTING: S3HostingSettings = {
  endpoint: '',
  region: '',
  bucket: '',
  accessKeyId: '',
  secretAccessKey: '',
  pathPrefix: 'magpie/',
  publicUrlBase: '',
};

export const EMPTY_IMAGE_HOSTING: ImageHostingSettings = {
  provider: 'github',
};

export interface Settings {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  llm?: LLMSettings;
  imageHosting?: ImageHostingSettings;
}

export const EMPTY_SETTINGS: Settings = {
  owner: '',
  repo: '',
  branch: 'main',
  token: '',
};

export function isConfigured(s: Settings | null): s is Settings {
  return !!s && !!s.owner && !!s.repo && !!s.branch && !!s.token;
}

export function isLLMEnabled(s: Settings | null | undefined): boolean {
  if (!s?.llm) return false;
  const { enabled, apiKey, model, baseUrl } = s.llm;
  return enabled && !!apiKey && !!model && !!baseUrl;
}

export function isLLMFeatureEnabled(s: Settings | null | undefined, feature: keyof LLMFeatures): boolean {
  return isLLMEnabled(s) && !!s!.llm!.features[feature];
}

export function isS3HostingEnabled(s: Settings | null | undefined): boolean {
  if (!s?.imageHosting || s.imageHosting.provider !== 's3') return false;
  const cfg = s.imageHosting.s3;
  if (!cfg) return false;
  return !!(cfg.endpoint && cfg.region && cfg.bucket && cfg.accessKeyId && cfg.secretAccessKey);
}
