import { describe, it, expect } from 'vitest';
import {
  signRequestV4,
  canonicalUri,
  canonicalQueryString,
  buildCanonicalHeaders,
  awsUriEncode,
  sha256Hex,
  toHex,
  formatAmzDate,
} from '../../src/lib/images/sign-s3';
import {
  composeKey,
  composePutUrl,
  composePublicUrl,
} from '../../src/lib/images/upload-s3';
import type { S3HostingSettings } from '../../src/types/settings';

describe('awsUriEncode', () => {
  it('原样保留 unreserved 字符', () => {
    expect(awsUriEncode('abcXYZ123-_.~', false)).toBe('abcXYZ123-_.~');
  });
  it('编码空格为 %20', () => {
    expect(awsUriEncode('hello world', false)).toBe('hello%20world');
  });
  it('encodeSlash=false 时保留 /', () => {
    expect(awsUriEncode('path/to/file', false)).toBe('path/to/file');
  });
  it('encodeSlash=true 时 / 编为 %2F', () => {
    expect(awsUriEncode('path/to/file', true)).toBe('path%2Fto%2Ffile');
  });
  it("编码 ! * ' ( )", () => {
    expect(awsUriEncode("a!b*c'd(e)f", false)).toBe('a%21b%2Ac%27d%28e%29f');
  });
  it('中文字符按 UTF-8 编码', () => {
    expect(awsUriEncode('图片', false)).toBe('%E5%9B%BE%E7%89%87');
  });
});

describe('canonicalUri', () => {
  it('空路径或 / 返回 /', () => {
    expect(canonicalUri('')).toBe('/');
    expect(canonicalUri('/')).toBe('/');
  });
  it('每段单独编码，保留 /', () => {
    expect(canonicalUri('/my bucket/foo bar')).toBe('/my%20bucket/foo%20bar');
  });
  it('正常 ASCII 路径不变', () => {
    expect(canonicalUri('/magpie/images/abc123.png')).toBe('/magpie/images/abc123.png');
  });
});

describe('canonicalQueryString', () => {
  it('按 key 字典序排序', () => {
    const params = new URLSearchParams('b=2&a=1&c=3');
    expect(canonicalQueryString(params)).toBe('a=1&b=2&c=3');
  });
  it('encode 空格 + 特殊字符', () => {
    const params = new URLSearchParams('q=hello world');
    expect(canonicalQueryString(params)).toBe('q=hello%20world');
  });
  it('空 params 返回空串', () => {
    expect(canonicalQueryString(new URLSearchParams())).toBe('');
  });
  it('同 key 多 value 按 value 二级排序', () => {
    const params = new URLSearchParams();
    params.append('k', 'b');
    params.append('k', 'a');
    expect(canonicalQueryString(params)).toBe('k=a&k=b');
  });
});

describe('buildCanonicalHeaders', () => {
  it('lowercase + 字典序 + signed list 分号', () => {
    const r = buildCanonicalHeaders({
      'Content-Type': 'image/png',
      Host: 'example.com',
      'X-Amz-Date': '20231115T120000Z',
    });
    expect(r.canonical).toBe(
      'content-type:image/png\nhost:example.com\nx-amz-date:20231115T120000Z\n',
    );
    expect(r.signed).toBe('content-type;host;x-amz-date');
  });
  it('value 内连续空白折叠为单空格', () => {
    const r = buildCanonicalHeaders({ a: '  hello   world  ' });
    expect(r.canonical).toBe('a:hello world\n');
  });
});

describe('toHex / sha256Hex', () => {
  it('空串 SHA-256 是 e3b0c44...', async () => {
    expect(await sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });
  it('"hello" SHA-256', async () => {
    expect(await sha256Hex('hello')).toBe(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
  });
  it('toHex 处理空 buffer 返回空串', () => {
    expect(toHex(new ArrayBuffer(0))).toBe('');
  });
  it('toHex 单字节 padStart 2 位', () => {
    const buf = new Uint8Array([0x01, 0xab, 0xff]).buffer;
    expect(toHex(buf)).toBe('01abff');
  });
});

describe('formatAmzDate', () => {
  it('UTC 格式化为 yyyymmddThhmmssZ', () => {
    const d = new Date(Date.UTC(2026, 4, 9, 12, 34, 56));
    const r = formatAmzDate(d);
    expect(r.dateTime).toBe('20260509T123456Z');
    expect(r.date).toBe('20260509');
  });
  it('单位数月日时分秒 padStart 0', () => {
    const d = new Date(Date.UTC(2026, 0, 1, 1, 2, 3));
    const r = formatAmzDate(d);
    expect(r.dateTime).toBe('20260101T010203Z');
    expect(r.date).toBe('20260101');
  });
});

describe('signRequestV4 — known-answer test against AWS docs sample', () => {
  // AWS docs sample request: GET https://examplebucket.s3.amazonaws.com/test.txt
  // with empty payload, fixed date 20130524T000000Z, region us-east-1
  // Reference: https://docs.aws.amazon.com/AmazonS3/latest/API/sig-v4-header-based-auth.html
  it('reproduces AWS-published Authorization header', async () => {
    const out = await signRequestV4({
      method: 'GET',
      url: 'https://examplebucket.s3.amazonaws.com/test.txt',
      headers: {
        Range: 'bytes=0-9',
      },
      payload: '',
      region: 'us-east-1',
      service: 's3',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
      now: new Date(Date.UTC(2013, 4, 24, 0, 0, 0)),
    });
    expect(out.headers['Authorization']).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
      'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date, ' +
      'Signature=f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41',
    );
  });

  it.skip('placeholder', () => {});
});

describe('composeKey', () => {
  it('无 prefix 返回 trimmed key', () => {
    expect(composeKey(undefined, 'abc.png')).toBe('abc.png');
    expect(composeKey('', '/abc.png')).toBe('abc.png');
  });
  it('prefix 末尾斜杠不重复', () => {
    expect(composeKey('magpie/', 'abc.png')).toBe('magpie/abc.png');
    expect(composeKey('magpie', '/abc.png')).toBe('magpie/abc.png');
    expect(composeKey('magpie/', '/abc.png')).toBe('magpie/abc.png');
  });
  it('多层 prefix 保留', () => {
    expect(composeKey('blog/2026/', 'x.png')).toBe('blog/2026/x.png');
  });
});

describe('composePutUrl', () => {
  it('endpoint 末尾斜杠规范化', () => {
    expect(composePutUrl('https://s3.amazonaws.com/', 'mybkt', 'foo.png'))
      .toBe('https://s3.amazonaws.com/mybkt/foo.png');
    expect(composePutUrl('https://s3.amazonaws.com', 'mybkt', 'foo.png'))
      .toBe('https://s3.amazonaws.com/mybkt/foo.png');
  });
  it('R2-style endpoint', () => {
    expect(composePutUrl('https://abc.r2.cloudflarestorage.com', 'mybkt', 'magpie/x.png'))
      .toBe('https://abc.r2.cloudflarestorage.com/mybkt/magpie/x.png');
  });
});

describe('composePublicUrl', () => {
  const base: S3HostingSettings = {
    endpoint: 'https://s3.amazonaws.com',
    region: 'us-east-1',
    bucket: 'mybkt',
    accessKeyId: 'AKIA',
    secretAccessKey: 'secret',
  };

  it('未填 publicUrlBase 时由 endpoint+bucket 推导', () => {
    expect(composePublicUrl(base, 'magpie/x.png'))
      .toBe('https://s3.amazonaws.com/mybkt/magpie/x.png');
  });
  it('填了 publicUrlBase 优先用它（CDN/自定义域名场景）', () => {
    expect(composePublicUrl({ ...base, publicUrlBase: 'https://cdn.example.com' }, 'magpie/x.png'))
      .toBe('https://cdn.example.com/magpie/x.png');
  });
  it('publicUrlBase 末尾斜杠规范化', () => {
    expect(composePublicUrl({ ...base, publicUrlBase: 'https://cdn.example.com/' }, 'x.png'))
      .toBe('https://cdn.example.com/x.png');
  });
  it('publicUrlBase 是空串当未填处理', () => {
    expect(composePublicUrl({ ...base, publicUrlBase: '   ' }, 'x.png'))
      .toBe('https://s3.amazonaws.com/mybkt/x.png');
  });
});

// (the original placeholder describe block re-opens for the second sample below)
describe('signRequestV4 — second sample', () => {
  it('returns canonical x-amz-date and content-sha256 headers', async () => {
    const out = await signRequestV4({
      method: 'PUT',
      url: 'https://my-bucket.s3.us-west-2.amazonaws.com/foo.png',
      headers: { 'Content-Type': 'image/png' },
      payload: 'hello',
      region: 'us-west-2',
      service: 's3',
      accessKeyId: 'AKIA',
      secretAccessKey: 'secret',
      now: new Date(Date.UTC(2026, 4, 10, 8, 0, 0)),
    });
    expect(out.headers['x-amz-date']).toBe('20260510T080000Z');
    expect(out.headers['x-amz-content-sha256']).toBe(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824',
    );
    expect(out.headers['host']).toBe('my-bucket.s3.us-west-2.amazonaws.com');
    expect(out.headers['Authorization']).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIA\//);
  });
});
