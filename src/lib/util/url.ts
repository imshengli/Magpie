// Single source of truth for "can Magpie touch this page?" checks.
// Used by both the background (before sending to content scripts) and the
// popup (preflight before closing for the fragment selector).
//
// We allow http(s) and local files. Chrome's privileged surfaces (chrome://,
// chrome-extension://, edge://, devtools://, view-source:, about:) refuse
// content-script injection — calling sendMessage on them silently fails or
// errors after the popup has already closed.

export function isInjectableUrl(url: string | undefined): boolean {
  if (!url) return false;
  return /^https?:/.test(url) || url.startsWith('file://');
}
