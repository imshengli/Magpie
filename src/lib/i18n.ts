// chrome.i18n helper. Two ways to translate:
//
//  1) In TS:    t('pop_capture_btn')
//               t('err_not_injectable', [url])
//
//  2) In HTML:  <h1 data-i18n="pop_target_repo">fallback</h1>
//               <input data-i18n-placeholder="opt_token_placeholder" />
//               <button data-i18n-title="app_action_title">…</button>
//               <span data-i18n-html="opt_hint_token_html"></span>
//     Then call applyI18n() once on DOMContentLoaded.

export function t(key: string, substitutions?: string[] | string): string {
  const result = chrome.i18n.getMessage(key, substitutions);
  return result || key;
}

export function applyI18n(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-html]').forEach((el) => {
    const key = el.getAttribute('data-i18n-html');
    if (key) el.innerHTML = t(key);
  });

  root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.placeholder = t(key);
  });

  root.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((el) => {
    const key = el.getAttribute('data-i18n-title');
    if (key) el.title = t(key);
  });
}
