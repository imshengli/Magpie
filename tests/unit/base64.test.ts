import { describe, it, expect } from 'vitest';
import { arrayBufferToBase64 } from '../../src/lib/util/base64';

describe('arrayBufferToBase64', () => {
  it('编码空 buffer 返回空字符串', () => {
    expect(arrayBufferToBase64(new ArrayBuffer(0))).toBe('');
  });

  it('编码 abc → YWJj（标准向量）', () => {
    const buffer = new TextEncoder().encode('abc').buffer;
    expect(arrayBufferToBase64(buffer)).toBe('YWJj');
  });

  it('编码 hello world → aGVsbG8gd29ybGQ=', () => {
    const buffer = new TextEncoder().encode('hello world').buffer;
    expect(arrayBufferToBase64(buffer)).toBe('aGVsbG8gd29ybGQ=');
  });

  it('编码全 0xFF 字节', () => {
    const buffer = new Uint8Array([0xff, 0xff, 0xff]).buffer;
    expect(arrayBufferToBase64(buffer)).toBe('////');
  });

  it('roundtrip 0..255 全部字节', () => {
    const bytes = new Uint8Array(256);
    for (let i = 0; i < 256; i++) bytes[i] = i;
    const encoded = arrayBufferToBase64(bytes.buffer);
    const decoded = atob(encoded);
    expect(decoded.length).toBe(256);
    for (let i = 0; i < 256; i++) {
      expect(decoded.charCodeAt(i)).toBe(i);
    }
  });

  it('能处理大 buffer（120KB，超过单 chunk 上限）', () => {
    const bytes = new Uint8Array(120_000);
    for (let i = 0; i < bytes.length; i++) bytes[i] = i % 256;
    const encoded = arrayBufferToBase64(bytes.buffer);
    expect(encoded.length).toBeGreaterThan(0);
    const decoded = atob(encoded);
    expect(decoded.length).toBe(120_000);
  });
});
