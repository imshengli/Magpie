// Magpie's i18n layer — replaces chrome.i18n at runtime so users can manually
// choose their preferred language in Settings (chrome.i18n itself is locked
// to the browser UI language with no override).
//
// Storage key 'preferredLang' in chrome.storage.local controls the choice:
//   'auto'  → detect from chrome.i18n.getUILanguage()
//   'zh_CN' → force Chinese
//   'en'    → force English
//
// Always falls back to en if the chosen locale is missing a key.
//
// Usage:
//   await initI18n();   // Once at entry point
//   applyI18n();        // Translate the DOM
//   t('pop_capture_btn');
//   t('err_not_injectable', [url]);

export type Lang = 'auto' | 'zh_CN' | 'en';
export const SUPPORTED_LANGS: readonly Lang[] = ['auto', 'zh_CN', 'en'] as const;
const FALLBACK_LANG = 'en';
const STORAGE_KEY = 'preferredLang';

interface MessageEntry {
  message: string;
  placeholders?: Record<string, { content: string }>;
}
type RawMessages = Record<string, MessageEntry>;

let primary: RawMessages = {};
let fallback: RawMessages = {};
let initPromise: Promise<void> | null = null;

async function loadLocale(lang: 'zh_CN' | 'en'): Promise<RawMessages> {
  try {
    const url = chrome.runtime.getURL(`_locales/${lang}/messages.json`);
    const res = await fetch(url);
    if (!res.ok) return {};
    return (await res.json()) as RawMessages;
  } catch {
    return {};
  }
}

function detectChromeLocale(): 'zh_CN' | 'en' {
  const ui = chrome.i18n.getUILanguage();
  return ui.toLowerCase().startsWith('zh') ? 'zh_CN' : 'en';
}

export async function getPreferredLang(): Promise<Lang> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const value = stored[STORAGE_KEY] as unknown;
  if (value === 'auto' || value === 'zh_CN' || value === 'en') return value;
  return 'auto';
}

export async function setPreferredLang(lang: Lang): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: lang });
}

export async function getActiveLang(): Promise<'zh_CN' | 'en'> {
  const pref = await getPreferredLang();
  return pref === 'auto' ? detectChromeLocale() : pref;
}

export function initI18n(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    const active = await getActiveLang();
    primary = await loadLocale(active);
    fallback = active === FALLBACK_LANG ? primary : await loadLocale(FALLBACK_LANG);
  })();
  return initPromise;
}

export function reloadI18n(): Promise<void> {
  initPromise = null;
  return initI18n();
}

export function t(key: string, subs?: string[] | string): string {
  const entry = primary[key] ?? fallback[key];
  if (!entry) {
    // Last-resort: chrome.i18n (works for keys we may have missed in our load)
    return chrome.i18n.getMessage(key, subs) || key;
  }
  return formatMessage(entry, normalizeSubs(subs));
}

function normalizeSubs(subs: string[] | string | undefined): string[] {
  if (!subs) return [];
  return Array.isArray(subs) ? subs : [subs];
}

function formatMessage(entry: MessageEntry, subs: string[]): string {
  let msg = entry.message;
  if (entry.placeholders) {
    for (const [name, def] of Object.entries(entry.placeholders)) {
      const idx = parseInt(def.content.replace('$', ''), 10) - 1;
      const value = subs[idx] ?? '';
      const re = new RegExp(`\\$${name}\\$`, 'gi');
      msg = msg.replace(re, value);
    }
  }
  return msg;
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

// Auto-reload when the user switches language in another context (e.g., options
// changes it while popup is open).
if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[STORAGE_KEY]) {
      void reloadI18n();
    }
  });
}
