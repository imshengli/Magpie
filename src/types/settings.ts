export type LLMProvider = 'openai' | 'anthropic';

export interface LLMFeatures {
  tags: boolean;
  summary: boolean;        // 阶段 2 启用
  slug: boolean;           // 阶段 3 启用
  formatMarkdown: boolean; // 阶段 3 启用
}

export interface LLMSettings {
  enabled: boolean;
  provider: LLMProvider;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
  features: LLMFeatures;
}

export const EMPTY_LLM_SETTINGS: LLMSettings = {
  enabled: false,
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  timeoutMs: 30000,
  features: {
    tags: false,
    summary: false,
    slug: false,
    formatMarkdown: false,
  },
};

export interface Settings {
  owner: string;
  repo: string;
  branch: string;
  token: string;
  llm?: LLMSettings;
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
