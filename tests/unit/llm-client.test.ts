import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { OpenAIClient } from '../../src/lib/llm/client-openai';
import { AnthropicClient } from '../../src/lib/llm/client-anthropic';
import { LLMHttpError, LLMTimeoutError } from '../../src/lib/llm/client-openai';

const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('OpenAIClient.complete', () => {
  it('成功响应返回 trimmed content', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { choices: [{ message: { content: '  hello  ' } }] }),
    );
    const c = new OpenAIClient('https://api.openai.com/v1', 'sk-x', 'gpt-4o-mini', 5000);
    expect(await c.complete({ system: 's', user: 'u' })).toBe('hello');
  });

  it('POST 到 {baseUrl}/chat/completions，带 Bearer 头', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { choices: [{ message: { content: 'ok' } }] }));
    const c = new OpenAIClient('https://api.deepseek.com/v1/', 'sk-test', 'm', 5000);
    await c.complete({ system: 's', user: 'u' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.deepseek.com/v1/chat/completions');
    expect((init as RequestInit).method).toBe('POST');
    const headers = (init as RequestInit).headers as Record<string, string>;
    expect(headers.authorization).toBe('Bearer sk-test');
  });

  it('401 抛 LLMHttpError', async () => {
    fetchMock.mockResolvedValue(new Response('unauthorized', { status: 401 }));
    const c = new OpenAIClient('https://api.openai.com/v1', 'bad', 'm', 5000);
    await expect(c.complete({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LLMHttpError);
  });

  it('AbortError 转 LLMTimeoutError', async () => {
    fetchMock.mockImplementation((_url, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        (init.signal as AbortSignal).addEventListener('abort', () => {
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    });
    const c = new OpenAIClient('https://api.openai.com/v1', 'sk-x', 'm', 50);
    await expect(c.complete({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LLMTimeoutError);
  });

  it('空 content 抛形状错', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { choices: [{ message: { content: '' } }] }));
    const c = new OpenAIClient('https://api.openai.com/v1', 'sk-x', 'm', 5000);
    await expect(c.complete({ system: 's', user: 'u' })).rejects.toThrow(/empty assistant content/);
  });
});

describe('OpenAIClient.ping', () => {
  it('成功返回 ok+reply', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { choices: [{ message: { content: 'OK' } }] }));
    const c = new OpenAIClient('https://api.openai.com/v1', 'sk-x', 'm', 5000);
    const r = await c.ping();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.reply).toBe('OK');
  });

  it('401 → reason: auth', async () => {
    fetchMock.mockResolvedValue(new Response('bad token', { status: 401 }));
    const c = new OpenAIClient('https://api.openai.com/v1', 'bad', 'm', 5000);
    const r = await c.ping();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('auth');
      expect(r.status).toBe(401);
    }
  });

  it('网络错（TypeError）→ reason: network', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const c = new OpenAIClient('https://api.openai.com/v1', 'sk-x', 'm', 5000);
    const r = await c.ping();
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('network');
  });
});

describe('AnthropicClient.complete', () => {
  it('成功响应抽 text', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, { content: [{ type: 'text', text: 'hello' }] }),
    );
    const c = new AnthropicClient('https://api.anthropic.com', 'sk-x', 'claude', 5000);
    expect(await c.complete({ system: 's', user: 'u' })).toBe('hello');
  });

  it('POST 到 {baseUrl}/v1/messages，带 anthropic 头', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { content: [{ type: 'text', text: 'ok' }] }));
    const c = new AnthropicClient('https://api.anthropic.com', 'sk-x', 'claude', 5000);
    await c.complete({ system: 's', user: 'u' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.anthropic.com/v1/messages');
    const headers = (init as RequestInit).headers as Record<string, string>;
    expect(headers['x-api-key']).toBe('sk-x');
    expect(headers['anthropic-version']).toBe('2023-06-01');
    expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
  });

  it('429 抛 LLMHttpError', async () => {
    fetchMock.mockResolvedValue(new Response('rate limited', { status: 429 }));
    const c = new AnthropicClient('https://api.anthropic.com', 'sk-x', 'claude', 5000);
    await expect(c.complete({ system: 's', user: 'u' })).rejects.toBeInstanceOf(LLMHttpError);
  });

  it('content 数组里没有 text 类型时抛形状错', async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, { content: [{ type: 'tool_use' }] }));
    const c = new AnthropicClient('https://api.anthropic.com', 'sk-x', 'claude', 5000);
    await expect(c.complete({ system: 's', user: 'u' })).rejects.toThrow(/no text content/);
  });
});
