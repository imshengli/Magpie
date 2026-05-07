import { describe, it, expect } from 'vitest';
import { parseHTML } from 'linkedom';
import { suggestTags, normalizeTag } from '../../src/lib/extract/tags';

function setup(headHtml: string): Document {
  const { document } = parseHTML(`<!DOCTYPE html><html><head>${headHtml}</head><body></body></html>`);
  return document as unknown as Document;
}

describe('normalizeTag', () => {
  it('trim 空格', () => expect(normalizeTag('  hello  ')).toBe('hello'));
  it('英文小写', () => expect(normalizeTag('React')).toBe('react'));
  it('中文保留原样', () => expect(normalizeTag('前端开发')).toBe('前端开发'));
  it('混排按中文判定，整体保留', () => expect(normalizeTag('React 入门')).toBe('React 入门'));
  it('过长返回 null', () => expect(normalizeTag('a'.repeat(50))).toBeNull());
  it('全标点返回 null', () => expect(normalizeTag('!@#$')).toBeNull());
  it('空字符串返回 null', () => expect(normalizeTag('')).toBeNull());
});

describe('suggestTags - meta keywords', () => {
  it('解析逗号分隔的 keywords', () => {
    const doc = setup(`<meta name="keywords" content="ai, llm, coding">`);
    expect(suggestTags(doc, 'https://example.com/')).toEqual(['ai', 'llm', 'coding']);
  });

  it('支持中文逗号 / 分号分隔', () => {
    const doc = setup(`<meta name="keywords" content="前端，React；TypeScript">`);
    expect(suggestTags(doc, 'https://example.com/')).toEqual(['前端', 'react', 'typescript']);
  });

  it('news_keywords 也算', () => {
    const doc = setup(`<meta name="news_keywords" content="AI,机器学习">`);
    expect(suggestTags(doc, 'https://example.com/')).toEqual(['ai', '机器学习']);
  });
});

describe('suggestTags - OpenGraph article meta', () => {
  it('解析多个 article:tag', () => {
    const doc = setup(`
      <meta property="article:tag" content="React" />
      <meta property="article:tag" content="Hooks" />
      <meta property="article:section" content="Frontend" />
    `);
    expect(suggestTags(doc, 'https://example.com/')).toContain('react');
    expect(suggestTags(doc, 'https://example.com/')).toContain('hooks');
    expect(suggestTags(doc, 'https://example.com/')).toContain('frontend');
  });
});

describe('suggestTags - JSON-LD', () => {
  it('解析 keywords 字符串', () => {
    const doc = setup(`
      <script type="application/ld+json">
        { "@type": "Article", "keywords": "AI, ML, RAG" }
      </script>
    `);
    const tags = suggestTags(doc, 'https://example.com/');
    expect(tags).toContain('ai');
    expect(tags).toContain('ml');
    expect(tags).toContain('rag');
  });

  it('解析 keywords 数组', () => {
    const doc = setup(`
      <script type="application/ld+json">
        { "keywords": ["GraphQL", "REST"] }
      </script>
    `);
    const tags = suggestTags(doc, 'https://example.com/');
    expect(tags).toContain('graphql');
    expect(tags).toContain('rest');
  });

  it('递归嵌套对象里的 articleSection', () => {
    const doc = setup(`
      <script type="application/ld+json">
        { "@graph": [{ "articleSection": "技术" }] }
      </script>
    `);
    expect(suggestTags(doc, 'https://example.com/')).toContain('技术');
  });

  it('无效 JSON 不抛错', () => {
    const doc = setup(`<script type="application/ld+json">not valid</script>`);
    expect(() => suggestTags(doc, 'https://example.com/')).not.toThrow();
  });
});

describe('suggestTags - 站点映射', () => {
  it.each([
    ['https://juejin.cn/post/123', '掘金'],
    ['https://www.github.com/foo/bar', 'github'],
    ['https://zhuanlan.zhihu.com/p/123', null],   // not www.zhihu.com
    ['https://medium.com/foo', 'medium'],
    ['https://dev.to/foo', 'dev.to'],
  ])('%s → %s', (url, expected) => {
    const doc = setup('');
    const tags = suggestTags(doc, url);
    if (expected) expect(tags).toContain(expected);
    else expect(tags).toEqual([]);
  });
});

describe('suggestTags - 行为细节', () => {
  it('去重', () => {
    const doc = setup(`
      <meta name="keywords" content="React, react, REACT">
    `);
    expect(suggestTags(doc, 'https://example.com/')).toEqual(['react']);
  });

  it('上限 8 个', () => {
    const many = Array.from({ length: 20 }, (_, i) => `tag${i}`).join(',');
    const doc = setup(`<meta name="keywords" content="${many}">`);
    expect(suggestTags(doc, 'https://example.com/').length).toBe(8);
  });

  it('无 meta 也无映射 → 空数组', () => {
    const doc = setup('');
    expect(suggestTags(doc, 'https://example.com/')).toEqual([]);
  });
});
