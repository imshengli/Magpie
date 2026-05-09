// OpenAI-compatible Chat Completions client. Works with OpenAI itself and
// any provider that mirrors the same surface: DeepSeek, Moonshot Kimi,
// SiliconFlow, OpenRouter, Doubao, Ollama (with /v1), etc.
//
// The user provides baseUrl + apiKey + model; we POST to {baseUrl}/chat/completions.

import type { LLMClient, LLMRequest, PingResult } from './types';

interface OpenAIChatResponse {
  choices?: Array<{ message?: { content?: string } }>;
  error?: { message?: string };
}

export class OpenAIClient implements LLMClient {
  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly model: string,
    private readonly timeoutMs: number,
  ) {}

  async complete(req: LLMRequest): Promise<string> {
    const url = joinUrl(this.baseUrl, '/chat/completions');
    const body = {
      model: this.model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      temperature: req.temperature ?? 0,
      max_tokens: req.maxTokens ?? 256,
    };

    const res = await fetchWithTimeout(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(body),
    }, this.timeoutMs);

    if (!res.ok) {
      const text = await safeText(res);
      throw new LLMHttpError(res.status, text);
    }

    const json = (await res.json()) as OpenAIChatResponse;
    const content = json.choices?.[0]?.message?.content?.trim();
    if (!content) throw new LLMShapeError('empty assistant content');
    return content;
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

// ─── shared helpers (also used by client-anthropic) ────────────────────────

export class LLMHttpError extends Error {
  constructor(public readonly status: number, public readonly body: string) {
    super(`HTTP ${status}: ${body.slice(0, 200)}`);
    this.name = 'LLMHttpError';
  }
}

export class LLMShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LLMShapeError';
  }
}

export class LLMTimeoutError extends Error {
  constructor() {
    super('request timed out');
    this.name = 'LLMTimeoutError';
  }
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new LLMTimeoutError();
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function safeText(res: Response): Promise<string> {
  try { return await res.text(); } catch { return ''; }
}

export function joinUrl(base: string, path: string): string {
  const b = base.replace(/\/+$/, '');
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${b}${p}`;
}

export function classifyPingError(err: unknown): PingResult {
  if (err instanceof LLMTimeoutError) {
    return { ok: false, reason: 'timeout', message: 'request timed out' };
  }
  if (err instanceof LLMHttpError) {
    if (err.status === 401 || err.status === 403) {
      return { ok: false, reason: 'auth', status: err.status, message: err.body || 'authentication failed' };
    }
    return { ok: false, reason: 'http', status: err.status, message: err.body || `HTTP ${err.status}` };
  }
  if (err instanceof TypeError) {
    // fetch network failure (CORS, DNS, offline, etc.)
    return { ok: false, reason: 'network', message: err.message };
  }
  if (err instanceof Error) {
    return { ok: false, reason: 'unknown', message: err.message };
  }
  return { ok: false, reason: 'unknown', message: String(err) };
}
