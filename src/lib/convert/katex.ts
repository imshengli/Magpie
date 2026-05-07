// Recognize KaTeX-rendered math and replace with $ / $$ delimited LaTeX.
// Strategy: pre-process the parsed Document BEFORE turndown sees it, by walking
// .katex-display (block) and .katex (inline) elements and extracting the
// original LaTeX from <annotation encoding="application/x-tex">.

const ANNOTATION_SELECTOR = 'annotation[encoding="application/x-tex"]';

export function preprocessKatex(doc: Document): void {
  // Block math first — outermost wrappers.
  doc.querySelectorAll('.katex-display').forEach((el) => {
    const tex = extractTex(el);
    if (tex) el.replaceWith(doc.createTextNode(`\n\n$$${tex}$$\n\n`));
  });

  // Remaining .katex elements are standalone inline math (their display
  // wrappers were already removed in the previous step).
  doc.querySelectorAll('.katex').forEach((el) => {
    const tex = extractTex(el);
    if (tex) el.replaceWith(doc.createTextNode(`$${tex}$`));
  });

  // Old MathJax / MathML scripts: <script type="math/tex">.
  doc.querySelectorAll('script[type^="math/tex"]').forEach((el) => {
    const tex = el.textContent?.trim();
    if (!tex) return;
    const isDisplay = (el.getAttribute('type') ?? '').includes('display');
    el.replaceWith(doc.createTextNode(isDisplay ? `\n\n$$${tex}$$\n\n` : `$${tex}$`));
  });
}

function extractTex(el: Element): string | null {
  const annotation = el.querySelector(ANNOTATION_SELECTOR);
  return annotation?.textContent?.trim() ?? null;
}
