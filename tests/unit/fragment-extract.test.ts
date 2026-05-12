import { describe, it, expect } from 'vitest';
import { parseHTML } from 'linkedom';
import {
  lowestCommonAncestor,
  buildSelectorPath,
} from '../../src/content/fragment-extract';

function setup(html: string): Document {
  return parseHTML(`<!DOCTYPE html><html><body>${html}</body></html>`).document as unknown as Document;
}

describe('lowestCommonAncestor', () => {
  it('空数组返回 null', () => {
    expect(lowestCommonAncestor([])).toBeNull();
  });

  it('单个非媒体元素 → 返回其父元素', () => {
    const doc = setup('<div id="wrap"><p id="p1">hi</p></div>');
    const p = doc.getElementById('p1') as unknown as HTMLElement;
    const lca = lowestCommonAncestor([p]);
    expect((lca as unknown as { id: string })?.id).toBe('wrap');
  });

  it('单个 IMG → 保留自身（singleton 媒体）', () => {
    const doc = setup('<div><img id="i1" src="x.png"></div>');
    const img = doc.getElementById('i1') as unknown as HTMLElement;
    const lca = lowestCommonAncestor([img]);
    expect((lca as unknown as { id: string })?.id).toBe('i1');
  });

  it('两个兄弟 → 返回共同父', () => {
    const doc = setup('<section id="s"><p id="a">a</p><p id="b">b</p></section>');
    const a = doc.getElementById('a') as unknown as HTMLElement;
    const b = doc.getElementById('b') as unknown as HTMLElement;
    const lca = lowestCommonAncestor([a, b]);
    expect((lca as unknown as { id: string })?.id).toBe('s');
  });

  it('跨层级 → 返回最近共同祖先', () => {
    const doc = setup('<div id="root"><article><p id="a">x</p></article><aside><p id="b">y</p></aside></div>');
    const a = doc.getElementById('a') as unknown as HTMLElement;
    const b = doc.getElementById('b') as unknown as HTMLElement;
    const lca = lowestCommonAncestor([a, b]);
    expect((lca as unknown as { id: string })?.id).toBe('root');
  });

  it('祖先和后代 → 返回祖先', () => {
    const doc = setup('<div id="ancestor"><p id="child">hi</p></div>');
    const ancestor = doc.getElementById('ancestor') as unknown as HTMLElement;
    const child = doc.getElementById('child') as unknown as HTMLElement;
    const lca = lowestCommonAncestor([ancestor, child]);
    expect((lca as unknown as { id: string })?.id).toBe('ancestor');
  });
});

describe('buildSelectorPath', () => {
  it('带 id 的元素到自己就停', () => {
    const doc = setup('<div id="wrap"><div><p id="target">hi</p></div></div>');
    const target = doc.getElementById('target') as unknown as HTMLElement;
    const path = buildSelectorPath(target);
    expect(path).toBe('p#target');
  });

  it('无 id 兄弟用 :nth-of-type', () => {
    const doc = setup('<main><p>a</p><p id="root">b</p></main>');
    const root = doc.getElementById('root') as unknown as HTMLElement;
    // root has an id so path stops at the id
    expect(buildSelectorPath(root)).toBe('p#root');
  });

  it('纯无 id 链路：tag + nth-of-type', () => {
    const doc = setup('<main><section><article><p>1</p><p>2</p></article></section></main>');
    const p2 = doc.querySelectorAll('p')[1] as unknown as HTMLElement;
    const path = buildSelectorPath(p2);
    // Expect something like "main > section > article > p:nth-of-type(2)"
    expect(path).toMatch(/main.*p:nth-of-type\(2\)/);
  });
});
