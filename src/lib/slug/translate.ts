// Wrapper around Chrome's built-in Translator API (Chrome 138+).
// Runs entirely on-device (Gemini Nano), free and private.
// Falls back to null when the API is unavailable so the caller can
// decide whether to use pinyin instead.

interface TranslatorInstance {
  translate(text: string): Promise<string>;
  destroy?(): void;
}

interface TranslatorAPI {
  availability(opts: { sourceLanguage: string; targetLanguage: string }): Promise<string>;
  create(opts: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (m: EventTarget) => void;
  }): Promise<TranslatorInstance>;
}

const TranslatorRef = (globalThis as { Translator?: TranslatorAPI }).Translator;

let cached: TranslatorInstance | null = null;
let initPromise: Promise<TranslatorInstance | null> | null = null;

export function isTranslatorAvailable(): boolean {
  return typeof TranslatorRef !== 'undefined';
}

export function hasChinese(text: string): boolean {
  return /[一-龥]/.test(text);
}

export async function translateChineseToEnglish(text: string): Promise<string | null> {
  if (!TranslatorRef) return null;
  if (!text.trim()) return null;
  try {
    const translator = await ensureTranslator();
    if (!translator) return null;
    const result = await translator.translate(text);
    return result?.trim() || null;
  } catch (err) {
    console.warn('[Magpie] translation failed:', err);
    return null;
  }
}

async function ensureTranslator(): Promise<TranslatorInstance | null> {
  if (cached) return cached;
  if (initPromise) return initPromise;
  initPromise = createTranslator().then((t) => {
    cached = t;
    initPromise = null;
    return t;
  });
  return initPromise;
}

async function createTranslator(): Promise<TranslatorInstance | null> {
  if (!TranslatorRef) return null;
  const availability = await TranslatorRef.availability({
    sourceLanguage: 'zh',
    targetLanguage: 'en',
  });
  if (availability === 'unavailable') {
    console.warn('[Magpie] Translator API: zh→en pair unavailable on this Chrome');
    return null;
  }
  return TranslatorRef.create({
    sourceLanguage: 'zh',
    targetLanguage: 'en',
  });
}
