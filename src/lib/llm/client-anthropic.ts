// Anthropic Messages API client. Browser-direct calls require the
// `anthropic-dangerous-direct-browser-access: true` header, otherwise
// Anthropic's edge rejects the request to discourage exposing keys.
// This is acceptable for Magpie because the user explicitly opts in
// and provides their own key (same trust model as the GitHub PAT).

import type { LLMClient, LLMRequest, PingResult } from './types';
import {
  LLMHttpError,
  LLMShapeError,
  classifyPingError,
  fetchWithTimeout,
  joinUrl,
  safeText,
} from './client-openai';

interface AnthropicMessageResponse {
  content?: Array<{ type: string; text?: string }>;
  error?: { message?: string; type?: string };
}

export class AnthropicClient implements LLMClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
  ) {}

  async complete(req: LLMRequest): Promise<string> {
    const url = joinUrl(this.baseUrl, '/v1/messages');
    const body = {
      model: this.model,
      max_tokens: req.maxTokens ?? 256,
      temperature: req.temperature ?? 0,
      system: req.system,
      messages: [{ role: 'user', content: req.user }],
    };

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': this.apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify(body),
    }, this.timeoutMs);

    if (!res.ok) {
      const text = await safeText(res);
      throw new LLMHttpError(res.status, text);
    }

    const json = (await res.json()) as AnthropicMessageResponse;
    const text = json.content?.find((c) => c.type === 'text')?.text?.trim();
    if (!text) throw new LLMShapeError('no text content in Anthropic response');
    return text;
  }

  async ping(): Promise<PingResult> {
    try {
      const reply = await this.complete({
        system: 'Reply with the single word OK and nothing else.',
        user: 'ping',
        maxTokens: 8,
        temperature: 0,
      });
      return { ok: true, reply };
    } catch (err) {
      return classifyPingError(err);
    }
  }
}
