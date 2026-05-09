// Shared types for the LLM client layer. Two providers (OpenAI-compatible
// and Anthropic) implement the same `LLMClient` interface, so callers in
// enhance.ts don't care which one is configured.

export interface LLMRequest {
  system: string;
  user: string;
  /** Default 256 tokens — enough for tags / slug / short summary. */
  maxTokens?: number;
  /** Default 0 for deterministic structured outputs (tags/slug). */
  temperature?: number;
}

export interface LLMClient {
  /** Returns the assistant text. Throws on transport / auth errors. */
  complete(req: LLMRequest): Promise<string>;
  /** Cheapest "are you alive" probe used by the test-connection button. */
  ping(): Promise<PingResult>;
}

export type PingResult =
  | { ok: true; reply: string }
  | { ok: false; reason: 'auth' | 'timeout' | 'network' | 'http' | 'unknown'; status?: number; message: string };

export type EnhanceResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: 'disabled' | 'parse' | 'auth' | 'timeout' | 'network' | 'http' | 'unknown'; message?: string };
