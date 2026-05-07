import { describe, it, expect } from 'vitest';
import { parseHTML } from 'linkedom';
import { preprocessKatex } from '../../src/lib/convert/katex';

function setup(innerHtml: string): Document {
  const { document } = parseHTML(`<!DOCTYPE html><html><body>${innerHtml}</body></html>`);
  return document as unknown as Document;
}

describe('preprocessKatex', () => {
  it('转换 inline .katex 为 $...$', () => {
    const doc = setup(`
      <p>能量公式 <span class="katex">
        <span class="katex-mathml">
          <math><semantics><mrow></mrow>
          <annotation encoding="application/x-tex">E = mc^2</annotation>
          </semantics></math>
        </span></span> 是相对论的核心。</p>
    `);
    preprocessKatex(doc);
    const text = doc.body.textContent ?? '';
    expect(text).toContain('$E = mc^2$');
    expect(text).not.toContain('katex');
  });

  it('转换 .katex-display 为 $$...$$', () => {
    const doc = setup(`
      <div class="katex-display">
        <span class="katex">
          <span class="katex-mathml">
            <math><semantics><mrow></mrow>
            <annotation encoding="application/x-tex">\\int_0^1 x^2 dx</annotation>
            </semantics></math>
          </span>
        </span>
      </div>
    `);
    preprocessKatex(doc);
    const text = doc.body.textContent ?? '';
    expect(text).toContain('$$\\int_0^1 x^2 dx$$');
  });

  it('display 内的 .katex 不会被二次处理', () => {
    const doc = setup(`
      <div class="katex-display">
        <span class="katex">
          <span class="katex-mathml">
            <math><annotation encoding="application/x-tex">a + b</annotation></math>
          </span>
        </span>
      </div>
    `);
    preprocessKatex(doc);
    const text = doc.body.textContent ?? '';
    expect(text).toContain('$$a + b$$');
    expect(text.match(/\$/g)?.length).toBe(4); // exactly $$ + $$
  });

  it('没有 annotation 的 .katex 不替换', () => {
    const doc = setup(`<span class="katex"><span class="katex-html">渲染 fallback</span></span>`);
    preprocessKatex(doc);
    expect(doc.body.querySelector('.katex')).not.toBeNull();
  });

  it('混合多个公式', () => {
    const doc = setup(`
      <p>勾股 <span class="katex"><math><annotation encoding="application/x-tex">a^2+b^2=c^2</annotation></math></span></p>
      <div class="katex-display"><math><annotation encoding="application/x-tex">\\sum_{i=1}^n i</annotation></math></div>
      <p>欧拉 <span class="katex"><math><annotation encoding="application/x-tex">e^{i\\pi}+1=0</annotation></math></span></p>
    `);
    preprocessKatex(doc);
    const text = doc.body.textContent ?? '';
    expect(text).toContain('$a^2+b^2=c^2$');
    expect(text).toContain('$$\\sum_{i=1}^n i$$');
    expect(text).toContain('$e^{i\\pi}+1=0$');
  });

  it('支持老版 MathJax script[type="math/tex"]', () => {
    const doc = setup(`<p>old: <script type="math/tex">x_1</script></p>`);
    preprocessKatex(doc);
    expect(doc.body.textContent).toContain('$x_1$');
  });

  it('支持 script[type="math/tex; mode=display"]', () => {
    const doc = setup(`<script type="math/tex; mode=display">F = ma</script>`);
    preprocessKatex(doc);
    expect(doc.body.textContent).toContain('$$F = ma$$');
  });
});
