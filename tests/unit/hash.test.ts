import { describe, it, expect } from 'vitest';
import { sha256Hex, extFromContentType, pickFilename } from '../../src/lib/images/hash';

describe('sha256Hex', () => {
  it('计算空数据的 SHA-256', async () => {
    const empty = new ArrayBuffer(0);
    const hex = await sha256Hex(empty);
    expect(hex).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('计算 abc 字节的 SHA-256', async () => {
    const bytes = new TextEncoder().encode('abc').buffer;
    const hex = await sha256Hex(bytes);
    expect(hex).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('返回 64 字符的小写 hex', async () => {
    const bytes = new TextEncoder().encode('hello').buffer;
    const hex = await sha256Hex(bytes);
    expect(hex.length).toBe(64);
    expect(hex).toMatch(/^[0-9a-f]+$/);
  });
});

describe('extFromContentType', () => {
  it.each([
    ['image/png', 'png'],
    ['image/jpeg', 'jpg'],
    ['image/jpg', 'jpg'],
    ['image/webp', 'webp'],
    ['image/gif', 'gif'],
    ['image/svg+xml', 'svg'],
    ['image/avif', 'avif'],
    ['image/bmp', 'bmp'],
    ['image/x-icon', 'ico'],
  ])('映射 %s → %s', (type, ext) => {
    expect(extFromContentType(type)).toBe(ext);
  });

  it('忽略 charset 等参数', () => {
    expect(extFromContentType('image/png; charset=binary')).toBe('png');
  });

  it('未知类型降级到 bin', () => {
    expect(extFromContentType('application/pdf')).toBe('bin');
  });

  it('null/空 → bin', () => {
    expect(extFromContentType(null)).toBe('bin');
    expect(extFromContentType('')).toBe('bin');
  });
});

describe('pickFilename', () => {
  it('首个 hash 用前 8 hex', () => {
    const used = new Map<string, string>();
    const name = pickFilename('a'.repeat(64), 'png', used);
    expect(name).toBe('aaaaaaaa.png');
    expect(used.get('aaaaaaaa')).toBe('a'.repeat(64));
  });

  it('同 hash 复用同文件名（dedup）', () => {
    const used = new Map<string, string>();
    const fullHash = 'b'.repeat(64);
    const first = pickFilename(fullHash, 'png', used);
    const second = pickFilename(fullHash, 'png', used);
    expect(first).toBe(second);
    expect(used.size).toBe(1);
  });

  it('短前缀冲突（不同内容）→ 延长到 10 hex', () => {
    const used = new Map<string, string>();
    const hashA = '12345678' + 'a'.repeat(56);
    const hashB = '12345678' + 'b'.repeat(56);
    const first = pickFilename(hashA, 'png', used);
    const second = pickFilename(hashB, 'png', used);
    expect(first).toBe('12345678.png');
    expect(second.startsWith('1234567')).toBe(true);
    expect(second.length).toBeGreaterThan(first.length);
  });

  it('多次冲突最终能落地', () => {
    const used = new Map<string, string>();
    const baseA = '1'.repeat(8) + 'a'.repeat(56);
    const baseB = '1'.repeat(10) + 'b'.repeat(54);
    const baseC = '1'.repeat(12) + 'c'.repeat(52);
    expect(pickFilename(baseA, 'png', used)).toBe('11111111.png');
    expect(pickFilename(baseB, 'png', used)).toBe('1111111111.png');
    expect(pickFilename(baseC, 'png', used)).toBe('111111111111.png');
  });
});
