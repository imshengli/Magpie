// Factory: pick the right client implementation based on the user's
// configured provider. Returns null when LLM is not enabled / fully
// configured so callers can short-circuit the fallback path.

import type { LLMSettings } from '../../types/settings';
import type { LLMClient } from './types';
import { OpenAIClient } from './client-openai';
import { AnthropicClient } from './client-anthropic';

export function createClient(llm: LLMSettings | undefined): LLMClient | null {
  if (!llm || !llm.enabled) return null;
  if (!llm.apiKey || !llm.model || !llm.baseUrl) return null;

  switch (llm.provider) {
    case 'openai':
      return new OpenAIClient(llm.baseUrl, llm.apiKey, llm.model, llm.timeoutMs);
    case 'anthropic':
      return new AnthropicClient(llm.baseUrl, llm.apiKey, llm.model, llm.timeoutMs);
    default:
      return null;
  }
}
