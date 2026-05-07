import { describe, it, expect } from 'vitest';
import { slugify, buildArticlePath } from '../../src/lib/slug/sanitize';

describe('slugify', () => {
  it('转换纯中文标题', () => {
    expect(slugify('如何构建 RAG')).toBe('ru-he-gou-jian-rag');
  });

  it('保留纯英文标题', () => {
    expect(slugify('How to Build RAG')).toBe('how-to-build-rag');
  });

  it('处理中英混排', () => {
    expect(slugify('深入理解 RAG 架构')).toBe('shen-ru-li-jie-rag-jia-gou');
  });

  it('保留数字', () => {
    expect(slugify('中文与English混排2026')).toBe('zhong-wen-yu-english-hun-pai-2026');
  });

  it('剥离 emoji 和特殊字符', () => {
    expect(slugify('🚀 火箭起飞')).toBe('huo-jian-qi-fei');
  });

  it('合并连续分隔符', () => {
    expect(slugify('A: B: C // D')).toBe('a-b-c-d');
  });

  it('修剪首尾空格与连字符', () => {
    expect(slugify('   leading and trailing   ')).toBe('leading-and-trailing');
  });

  it('超长标题截断到 80 字符以内', () => {
    const longTitle = 'a'.repeat(200);
    const result = slugify(longTitle);
    expect(result.length).toBeLessThanOrEqual(80);
  });

  it('全 emoji 标题降级到 untitled-*', () => {
    const result = slugify('🎉🎊✨');
    expect(result).toMatch(/^untitled-[a-z0-9]+$/);
  });

  it('空字符串降级到 untitled-*', () => {
    expect(slugify('')).toMatch(/^untitled-[a-z0-9]+$/);
  });

  it('截断时优先在连字符处断开', () => {
    const title = `${'word-'.repeat(20)}END`;
    const result = slugify(title);
    expect(result.endsWith('-')).toBe(false);
    expect(result.length).toBeLessThanOrEqual(80);
  });
});

describe('buildArticlePath', () => {
  it('组合日期前缀与 slug', () => {
    const date = new Date('2026-05-07T10:30:00');
    expect(buildArticlePath('如何构建 RAG', date)).toBe('articles/2026-05-07-ru-he-gou-jian-rag');
  });

  it('补零月份和日期', () => {
    const date = new Date('2026-01-05T00:00:00');
    expect(buildArticlePath('Hello', date)).toBe('articles/2026-01-05-hello');
  });

  it('使用本地时区的日期（不是 UTC）', () => {
    const date = new Date(2026, 4, 7, 23, 59);
    expect(buildArticlePath('test', date)).toBe('articles/2026-05-07-test');
  });
});
