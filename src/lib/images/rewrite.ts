// Walk a parsed Document and replace <img src> with local paths from the
// supplied map. Failed downloads keep the absolute URL so MD still renders.

import { bestUrl, LAZY_IMG_ATTRS } from '../extract/image-urls';

export function rewriteImageSrc(
  doc: Document,
  urlMap: Map<string, string>,
  baseUrl: string,
): void {
  doc.querySelectorAll('img').forEach((img) => {
    const original = bestUrl(img as HTMLImageElement, baseUrl);
    if (!original) return;
    const localPath = urlMap.get(original);
    img.setAttribute('src', localPath ?? original);
    img.removeAttribute('srcset');
    LAZY_IMG_ATTRS.forEach((attr) => img.removeAttribute(attr));
  });
}
