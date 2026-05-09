import { describe, it, expect } from 'vitest';
import { parseTagsResponse } from '../../src/lib/llm/parsers';
import { sanitizeSummary, sanitizeSlug, unwrapFencedMarkdown } from '../../src/lib/llm/prompts';

describe('parseTagsResponse', () => {
  it('解析裸 JSON 数组', () => {
    expect(parseTagsResponse('["a", "b", "c"]')).toEqual(['a', 'b', 'c']);
  });

  it('解析代码块包裹的 JSON', () => {
    const raw = '```json\n["LLM", "Anthropic"]\n```';
    expect(parseTagsResponse(raw)).toEqual(['LLM', 'Anthropic']);
  });

  it('剥离前置说明文字', () => {
    const raw = 'Sure, here are the tags:\n["foo", "bar"]\nHope this helps!';
    expect(parseTagsResponse(raw)).toEqual(['foo', 'bar']);
  });

  it('保留中文标签', () => {
    expect(parseTagsResponse('["前端", "React"]')).toEqual(['前端', 'React']);
  });

  it('过滤非字符串成员', () => {
    expect(parseTagsResponse('["a", 123, null, "b"]')).toEqual(['a', 'b']);
  });

  it('过滤过长标签', () => {
    const long = 'x'.repeat(50);
    expect(parseTagsResponse(`["short", "${long}"]`)).toEqual(['short']);
  });

  it('去重（不区分大小写）', () => {
    expect(parseTagsResponse('["LLM", "llm", "Anthropic"]')).toEqual(['LLM', 'Anthropic']);
  });

  it('截断到最多 8 个', () => {
    const arr = JSON.stringify(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']);
    expect(parseTagsResponse(arr)).toHaveLength(8);
  });

  it('无 JSON 数组时抛错', () => {
    expect(() => parseTagsResponse('sorry, I cannot help')).toThrow(/no JSON array/);
  });

  it('数组成员全无效时抛错', () => {
    expect(() => parseTagsResponse('[123, null, ""]')).toThrow(/no usable/);
  });

  it('非数组顶层值抛错', () => {
    expect(() => parseTagsResponse('not even close')).toThrow();
  });

  it('支持嵌套但忽略内层（取顶层）', () => {
    expect(parseTagsResponse('["[bracket]", "ok"]')).toEqual(['[bracket]', 'ok']);
  });

  it('trim 空白', () => {
    expect(parseTagsResponse('["  spaced  ", "x"]')).toEqual(['spaced', 'x']);
  });
});

describe('sanitizeSummary', () => {
  it('剥离两端英文双引号', () => {
    expect(sanitizeSummary('"hello world"')).toBe('hello world');
  });

  it('剥离两端中文引号', () => {
    expect(sanitizeSummary('"你好世界"')).toBe('你好世界');
  });

  it('剥离两端单引号', () => {
    expect(sanitizeSummary("'foo bar'")).toBe('foo bar');
  });

  it('内部换行折叠为单空格', () => {
    expect(sanitizeSummary('line one\nline two\nline three')).toBe('line one line two line three');
  });

  it('多个空白折叠', () => {
    expect(sanitizeSummary('a  b   c\t\td')).toBe('a b c d');
  });

  it('trim 两端空白', () => {
    expect(sanitizeSummary('   summary   ')).toBe('summary');
  });

  it('不剥离单边引号', () => {
    expect(sanitizeSummary('it"s ok')).toBe('it"s ok');
  });

  it('空字符串返回空', () => {
    expect(sanitizeSummary('   ')).toBe('');
  });
});

describe('sanitizeSlug', () => {
  it('已合规的 kebab-case 原样返回', () => {
    expect(sanitizeSlug('how-to-build-rag')).toBe('how-to-build-rag');
  });

  it('全部转小写', () => {
    expect(sanitizeSlug('How-To-Build-RAG')).toBe('how-to-build-rag');
  });

  it('剥离两端引号 + 反引号', () => {
    expect(sanitizeSlug('"foo-bar"')).toBe('foo-bar');
    expect(sanitizeSlug('`foo-bar`')).toBe('foo-bar');
  });

  it('多余字符替换为单连字符', () => {
    expect(sanitizeSlug('Hello, World!')).toBe('hello-world');
  });

  it('剥离首尾连字符', () => {
    expect(sanitizeSlug('---hello---')).toBe('hello');
  });

  it('只取首个非空行', () => {
    expect(sanitizeSlug('\n  \nfirst-slug\nignored explanation')).toBe('first-slug');
  });

  it('截断到最长 60 字符（在连字符处切）', () => {
    const long = `${'word-'.repeat(20)}end`; // ≈ 100 chars
    const out = sanitizeSlug(long);
    expect(out.length).toBeLessThanOrEqual(60);
    expect(out.endsWith('-')).toBe(false);
  });

  it('结果太短抛错', () => {
    expect(() => sanitizeSlug('a')).toThrow(/too short/);
    expect(() => sanitizeSlug('!@')).toThrow(/too short/);
  });

  it('数字+字母混排保留', () => {
    expect(sanitizeSlug('GPT-4o release notes')).toBe('gpt-4o-release-notes');
  });
});

describe('unwrapFencedMarkdown', () => {
  it('不带围栏原样返回', () => {
    expect(unwrapFencedMarkdown('# heading\n\ntext')).toBe('# heading\n\ntext');
  });

  it('剥离 ```markdown ... ```', () => {
    expect(unwrapFencedMarkdown('```markdown\n# hi\ntext\n```')).toBe('# hi\ntext');
  });

  it('剥离 ```md ... ```', () => {
    expect(unwrapFencedMarkdown('```md\nfoo\n```')).toBe('foo');
  });

  it('剥离裸 ``` ... ```', () => {
    expect(unwrapFencedMarkdown('```\nfoo bar\n```')).toBe('foo bar');
  });

  it('内部代码块不被误剥', () => {
    const md = '# title\n\n```python\nprint("hi")\n```\n\nmore';
    expect(unwrapFencedMarkdown(md)).toBe(md);
  });
});
