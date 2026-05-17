import { getSettings, saveSettings, clearSettings } from '../lib/storage/settings';
import {
  EMPTY_SETTINGS,
  EMPTY_LLM_SETTINGS,
  EMPTY_S3_HOSTING,
  type Settings,
  type LLMSettings,
  type LLMCustomPrompts,
  type LLMProvider,
  type ImageHostingSettings,
  type ImageHostingProvider,
  type S3HostingSettings,
} from '../types/settings';
import { testConnection, type ConnectionResult } from '../lib/github/test-connection';
import { createClient as createLLMClient } from '../lib/llm/client';
import {
  tagsSystemPrompt,
  summarySystemPrompt,
  slugSystemPrompt,
  formatMdSystemPrompt,
  type PromptLang,
} from '../lib/llm/prompts';
import { testS3Connection } from '../lib/images/upload-s3';
import {
  applyI18n,
  initI18n,
  reloadI18n,
  t,
  getPreferredLang,
  setPreferredLang,
  type Lang,
} from '../lib/i18n';

await initI18n();
applyI18n();

// ─── Hash router ───────────────────────────────────────────────────────────

type Route = 'about' | 'settings' | 'ai' | 'images' | 'guide' | 'feedback';
const VALID_ROUTES: readonly Route[] = ['about', 'settings', 'ai', 'images', 'guide', 'feedback'] as const;
const DEFAULT_ROUTE: Route = 'settings';

function parseRoute(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  return (VALID_ROUTES as readonly string[]).includes(raw) ? (raw as Route) : DEFAULT_ROUTE;
}

function activateRoute(route: Route): void {
  document.querySelectorAll<HTMLElement>('.view').forEach((el) => {
    el.classList.toggle('view--current', el.dataset.view === route);
  });
  document.querySelectorAll<HTMLElement>('.nav-item').forEach((el) => {
    el.classList.toggle('nav-item--active', el.dataset.route === route);
  });
  // Scroll the content area to top so a deep section doesn't carry over.
  document.querySelector('.content')?.scrollTo?.({ top: 0 });
}

window.addEventListener('hashchange', () => activateRoute(parseRoute()));
// Normalize URL on first load so reload preserves the active tab.
if (!window.location.hash) {
  window.history.replaceState(null, '', `#/${DEFAULT_ROUTE}`);
}
activateRoute(parseRoute());

// ─── Settings form ─────────────────────────────────────────────────────────

const form = document.getElementById('form') as HTMLFormElement;
const clearBtn = document.getElementById('clear') as HTMLButtonElement;
const testBtn = document.getElementById('test') as HTMLButtonElement;
const langSelect = document.getElementById('lang') as HTMLSelectElement;
const statusEl = document.getElementById('status') as HTMLSpanElement;
const testResultEl = document.getElementById('testResult') as HTMLElement;

langSelect.value = await getPreferredLang();
langSelect.addEventListener('change', async () => {
  await setPreferredLang(langSelect.value as Lang);
  await reloadI18n();
  applyI18n();
});

function readForm(): Settings {
  const data = new FormData(form);
  return {
    owner: String(data.get('owner') ?? '').trim(),
    repo: String(data.get('repo') ?? '').trim(),
    branch: String(data.get('branch') ?? '').trim() || 'main',
    token: String(data.get('token') ?? '').trim(),
  };
}

function fillForm(s: Settings): void {
  (form.elements.namedItem('owner')  as HTMLInputElement).value = s.owner;
  (form.elements.namedItem('repo')   as HTMLInputElement).value = s.repo;
  (form.elements.namedItem('branch') as HTMLInputElement).value = s.branch;
  (form.elements.namedItem('token')  as HTMLInputElement).value = s.token;
}

function flash(message: string, kind: 'ok' | 'err'): void {
  statusEl.textContent = message;
  statusEl.className = `status status--${kind}`;
  window.setTimeout(() => {
    statusEl.textContent = '';
    statusEl.className = 'status';
  }, 2400);
}

function validate(s: Settings): string | null {
  if (!s.owner) return t('validate_owner_required');
  if (!s.repo) return t('validate_repo_required');
  if (!s.branch) return t('validate_branch_required');
  if (!s.token) return t('validate_token_required');
  if (!/^[\w.-]+$/.test(s.owner)) return t('validate_owner_invalid');
  if (!/^[\w.-]+$/.test(s.repo)) return t('validate_repo_invalid');
  return null;
}

function renderTest(result: ConnectionResult): void {
  testResultEl.hidden = false;
  if (!result.ok) {
    testResultEl.className = 'test-result test-result--err';
    testResultEl.textContent = t('opt_test_fail', [result.error ?? '']);
    return;
  }
  testResultEl.className = 'test-result test-result--ok';
  const branchLine = result.branchExists
    ? `${escapeHtml(result.configuredBranch ?? '')} <span class="test-result__value">${t('opt_test_branch_exists')}</span>`
    : `${escapeHtml(result.configuredBranch ?? '')} <span class="test-result__warn">${t('opt_test_branch_missing')}</span>`;
  const writeLine = result.canPush
    ? t('opt_test_writable')
    : `<span class="test-result__warn">${t('opt_test_readonly')}</span>`;
  testResultEl.innerHTML = `
    <div><strong>${t('opt_test_ok')}</strong></div>
    <div class="test-result__row"><span class="test-result__key">${t('opt_test_user')}</span><span class="test-result__value">${escapeHtml(result.user ?? '')}</span></div>
    <div class="test-result__row"><span class="test-result__key">${t('opt_test_repo')}</span><span class="test-result__value">${escapeHtml(result.repoFullName ?? '')}${result.isPrivate ? ' (private)' : ''}</span></div>
    <div class="test-result__row"><span class="test-result__key">${t('opt_test_default_branch')}</span><span class="test-result__value">${escapeHtml(result.defaultBranch ?? '')}</span></div>
    <div class="test-result__row"><span class="test-result__key">${t('opt_test_target_branch')}</span><span>${branchLine}</span></div>
    <div class="test-result__row"><span class="test-result__key">${t('opt_test_write')}</span><span>${writeLine}</span></div>
  `;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':  return '&amp;';
      case '<':  return '&lt;';
      case '>':  return '&gt;';
      case '"':  return '&quot;';
      default:   return '&#39;';
    }
  });
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const next = readForm();
  const err = validate(next);
  if (err) { flash(err, 'err'); return; }
  await saveSettings(next);
  flash(t('btn_saved'), 'ok');
});

clearBtn.addEventListener('click', async () => {
  await clearSettings();
  fillForm(EMPTY_SETTINGS);
  testResultEl.hidden = true;
  flash(t('btn_cleared'), 'ok');
});

testBtn.addEventListener('click', async () => {
  const next = readForm();
  const err = validate(next);
  if (err) { flash(err, 'err'); return; }
  testBtn.disabled = true;
  testBtn.textContent = t('btn_testing');
  testResultEl.hidden = false;
  testResultEl.className = 'test-result';
  testResultEl.textContent = t('opt_test_connecting');
  try {
    const result = await testConnection(next);
    renderTest(result);
  } finally {
    testBtn.disabled = false;
    testBtn.textContent = t('btn_test_connection');
  }
});

// ─── LLM (AI Boost) form ───────────────────────────────────────────────────

const llmForm           = document.getElementById('llmForm')       as HTMLFormElement;
const llmEnabledEl      = document.getElementById('llmEnabled')    as HTMLInputElement;
const llmProviderEl     = document.getElementById('llmProvider')   as HTMLSelectElement;
const llmBaseUrlEl      = document.getElementById('llmBaseUrl')    as HTMLInputElement;
const llmApiKeyEl       = document.getElementById('llmApiKey')     as HTMLInputElement;
const llmModelEl        = document.getElementById('llmModel')      as HTMLInputElement;
const llmTimeoutEl      = document.getElementById('llmTimeout')    as HTMLInputElement;
const featTagsEl        = document.getElementById('featTags')      as HTMLInputElement;
const featSummaryEl     = document.getElementById('featSummary')   as HTMLInputElement;
const featSlugEl        = document.getElementById('featSlug')      as HTMLInputElement;
const featFormatMdEl    = document.getElementById('featFormatMd')  as HTMLInputElement;
const llmTestBtn        = document.getElementById('llmTest')       as HTMLButtonElement;
const llmClearBtn       = document.getElementById('llmClear')      as HTMLButtonElement;
const llmStatusEl       = document.getElementById('llmStatus')     as HTMLSpanElement;
const llmTestResultEl   = document.getElementById('llmTestResult') as HTMLElement;

const customPromptTagsEl      = document.getElementById('customPromptTags')      as HTMLTextAreaElement;
const customPromptSummaryEl   = document.getElementById('customPromptSummary')   as HTMLTextAreaElement;
const customPromptSlugEl      = document.getElementById('customPromptSlug')      as HTMLTextAreaElement;
const customPromptFormatMdEl  = document.getElementById('customPromptFormatMd')  as HTMLTextAreaElement;
const resetPromptTagsBtn      = document.getElementById('resetPromptTags')       as HTMLButtonElement;
const resetPromptSummaryBtn   = document.getElementById('resetPromptSummary')    as HTMLButtonElement;
const resetPromptSlugBtn      = document.getElementById('resetPromptSlug')       as HTMLButtonElement;
const resetPromptFormatMdBtn  = document.getElementById('resetPromptFormatMd')   as HTMLButtonElement;

const PROVIDER_DEFAULTS: Record<LLMProvider, { baseUrl: string; model: string }> = {
  openai:    { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-haiku-4-5' },
};

function isBuiltinPrompt(value: string, defaultFn: (lang: PromptLang) => string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return true;
  return trimmed === defaultFn('zh').trim() || trimmed === defaultFn('en').trim();
}

function readCustomPrompts(): LLMCustomPrompts | undefined {
  const tags           = isBuiltinPrompt(customPromptTagsEl.value, tagsSystemPrompt)         ? undefined : customPromptTagsEl.value.trim();
  const summary        = isBuiltinPrompt(customPromptSummaryEl.value, summarySystemPrompt)    ? undefined : customPromptSummaryEl.value.trim();
  const slug           = isBuiltinPrompt(customPromptSlugEl.value, slugSystemPrompt)          ? undefined : customPromptSlugEl.value.trim();
  const formatMarkdown = isBuiltinPrompt(customPromptFormatMdEl.value, formatMdSystemPrompt)  ? undefined : customPromptFormatMdEl.value.trim();
  if (!tags && !summary && !slug && !formatMarkdown) return undefined;
  return { tags, summary, slug, formatMarkdown };
}

function readLLMForm(): LLMSettings {
  const provider = (llmProviderEl.value as LLMProvider);
  const timeout = Number.parseInt(llmTimeoutEl.value, 10);
  return {
    enabled:  llmEnabledEl.checked,
    provider,
    baseUrl:  llmBaseUrlEl.value.trim(),
    apiKey:   llmApiKeyEl.value.trim(),
    model:    llmModelEl.value.trim(),
    timeoutMs: Number.isFinite(timeout) && timeout >= 1000 ? timeout : EMPTY_LLM_SETTINGS.timeoutMs,
    features: {
      tags:           featTagsEl.checked,
      summary:        featSummaryEl.checked,
      slug:           featSlugEl.checked,
      formatMarkdown: featFormatMdEl.checked,
    },
    customPrompts: readCustomPrompts(),
  };
}

function fillLLMForm(llm: LLMSettings | undefined): void {
  const v = llm ?? EMPTY_LLM_SETTINGS;
  llmEnabledEl.checked  = v.enabled;
  llmProviderEl.value   = v.provider;
  llmBaseUrlEl.value    = v.baseUrl;
  llmApiKeyEl.value     = v.apiKey;
  llmModelEl.value      = v.model;
  llmTimeoutEl.value    = String(v.timeoutMs);
  featTagsEl.checked     = v.features.tags;
  featSummaryEl.checked  = v.features.summary;
  featSlugEl.checked     = v.features.slug;
  featFormatMdEl.checked = v.features.formatMarkdown;
  const lang = currentPromptLang();
  customPromptTagsEl.value     = v.customPrompts?.tags           ?? tagsSystemPrompt(lang);
  customPromptSummaryEl.value  = v.customPrompts?.summary        ?? summarySystemPrompt(lang);
  customPromptSlugEl.value     = v.customPrompts?.slug           ?? slugSystemPrompt(lang);
  customPromptFormatMdEl.value = v.customPrompts?.formatMarkdown ?? formatMdSystemPrompt(lang);
}

function validateLLM(s: LLMSettings): string | null {
  if (!s.enabled) return null;
  if (!s.baseUrl) return t('validate_llm_base_url_required');
  if (!s.apiKey)  return t('validate_llm_api_key_required');
  if (!s.model)   return t('validate_llm_model_required');
  try {
    new URL(s.baseUrl);
  } catch { return t('validate_llm_base_url_invalid'); }
  return null;
}

function flashLLM(message: string, kind: 'ok' | 'err'): void {
  llmStatusEl.textContent = message;
  llmStatusEl.className = `status status--${kind}`;
  window.setTimeout(() => {
    llmStatusEl.textContent = '';
    llmStatusEl.className = 'status';
  }, 2400);
}

llmProviderEl.addEventListener('change', () => {
  // When switching providers, prefill defaults only if the user hasn't
  // typed anything custom yet — don't clobber an existing baseUrl/model.
  const provider = llmProviderEl.value as LLMProvider;
  const def = PROVIDER_DEFAULTS[provider];
  if (!llmBaseUrlEl.value.trim() || isAnyDefaultBaseUrl(llmBaseUrlEl.value.trim())) {
    llmBaseUrlEl.value = def.baseUrl;
  }
  if (!llmModelEl.value.trim() || isAnyDefaultModel(llmModelEl.value.trim())) {
    llmModelEl.value = def.model;
  }
});

function isAnyDefaultBaseUrl(v: string): boolean {
  return Object.values(PROVIDER_DEFAULTS).some((d) => d.baseUrl === v);
}
function isAnyDefaultModel(v: string): boolean {
  return Object.values(PROVIDER_DEFAULTS).some((d) => d.model === v);
}

llmForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const llm = readLLMForm();
  const err = validateLLM(llm);
  if (err) { flashLLM(err, 'err'); return; }
  const current = await getSettings();
  await saveSettings({ ...current, llm });
  flashLLM(t('btn_saved'), 'ok');
});

llmClearBtn.addEventListener('click', async () => {
  fillLLMForm(EMPTY_LLM_SETTINGS);
  llmTestResultEl.hidden = true;
  const current = await getSettings();
  const { llm: _drop, ...rest } = current;
  void _drop;
  await saveSettings(rest as Settings);
  flashLLM(t('btn_cleared'), 'ok');
});

function currentPromptLang(): PromptLang {
  return langSelect.value === 'en' ? 'en' : 'zh';
}

resetPromptTagsBtn.addEventListener('click', () => {
  customPromptTagsEl.value = tagsSystemPrompt(currentPromptLang());
});
resetPromptSummaryBtn.addEventListener('click', () => {
  customPromptSummaryEl.value = summarySystemPrompt(currentPromptLang());
});
resetPromptSlugBtn.addEventListener('click', () => {
  customPromptSlugEl.value = slugSystemPrompt(currentPromptLang());
});
resetPromptFormatMdBtn.addEventListener('click', () => {
  customPromptFormatMdEl.value = formatMdSystemPrompt(currentPromptLang());
});

llmTestBtn.addEventListener('click', async () => {
  const llm = readLLMForm();
  // For testing, force enabled=true regardless of checkbox so the user
  // can ping without committing the toggle.
  const probeLlm: LLMSettings = { ...llm, enabled: true };
  const err = validateLLM(probeLlm);
  if (err) { flashLLM(err, 'err'); return; }

  const client = createLLMClient(probeLlm);
  if (!client) { flashLLM(t('ai_test_fail_other', ['no client']), 'err'); return; }

  llmTestBtn.disabled = true;
  llmTestBtn.textContent = t('btn_testing');
  llmTestResultEl.hidden = false;
  llmTestResultEl.className = 'test-result';
  llmTestResultEl.textContent = t('opt_test_connecting');
  try {
    const r = await client.ping();
    if (r.ok) {
      llmTestResultEl.className = 'test-result test-result--ok';
      llmTestResultEl.innerHTML = `
        <div><strong>${t('ai_test_ok', [escapeHtml(probeLlm.model)])}</strong></div>
        <div class="test-result__row">
          <span class="test-result__key">${t('ai_test_reply')}</span>
          <span class="test-result__value">${escapeHtml(r.reply)}</span>
        </div>`;
    } else {
      llmTestResultEl.className = 'test-result test-result--err';
      llmTestResultEl.textContent = describeLLMError(r.reason, r.message, r.status);
    }
  } finally {
    llmTestBtn.disabled = false;
    llmTestBtn.textContent = t('btn_test_llm');
  }
});

function describeLLMError(reason: string, message: string, status?: number): string {
  switch (reason) {
    case 'auth':    return t('ai_test_fail_auth');
    case 'timeout': return t('ai_test_fail_timeout');
    case 'network': return t('ai_test_fail_network', [message]);
    case 'http':    return t('ai_test_fail_http', [String(status ?? '?'), message]);
    default:        return t('ai_test_fail_other', [message]);
  }
}

// ─── Image hosting form ───────────────────────────────────────────────────

const imagesForm           = document.getElementById('imagesForm')          as HTMLFormElement;
const imagesProviderEl     = document.getElementById('imagesProvider')      as HTMLSelectElement;
const s3FieldsetEl         = document.getElementById('s3Fieldset')          as HTMLFieldSetElement;
const s3EndpointEl         = document.getElementById('s3Endpoint')          as HTMLInputElement;
const s3RegionEl           = document.getElementById('s3Region')            as HTMLInputElement;
const s3BucketEl           = document.getElementById('s3Bucket')            as HTMLInputElement;
const s3AccessKeyEl        = document.getElementById('s3AccessKey')         as HTMLInputElement;
const s3SecretKeyEl        = document.getElementById('s3SecretKey')         as HTMLInputElement;
const s3PathPrefixEl       = document.getElementById('s3PathPrefix')        as HTMLInputElement;
const s3PublicUrlBaseEl    = document.getElementById('s3PublicUrlBase')     as HTMLInputElement;
const imagesTestBtn        = document.getElementById('imagesTest')          as HTMLButtonElement;
const imagesClearBtn       = document.getElementById('imagesClear')         as HTMLButtonElement;
const imagesStatusEl       = document.getElementById('imagesStatus')        as HTMLSpanElement;
const imagesTestResultEl   = document.getElementById('imagesTestResult')    as HTMLElement;

function readS3Form(): S3HostingSettings {
  return {
    endpoint:        s3EndpointEl.value.trim(),
    region:          s3RegionEl.value.trim(),
    bucket:          s3BucketEl.value.trim(),
    accessKeyId:     s3AccessKeyEl.value.trim(),
    secretAccessKey: s3SecretKeyEl.value.trim(),
    pathPrefix:      s3PathPrefixEl.value.trim() || undefined,
    publicUrlBase:   s3PublicUrlBaseEl.value.trim() || undefined,
  };
}

function readImagesForm(): ImageHostingSettings {
  const provider = imagesProviderEl.value as ImageHostingProvider;
  return provider === 's3'
    ? { provider, s3: readS3Form() }
    : { provider };
}

function fillImagesForm(hosting: ImageHostingSettings | undefined): void {
  const provider = hosting?.provider ?? 'github';
  imagesProviderEl.value = provider;
  const s = hosting?.s3 ?? EMPTY_S3_HOSTING;
  s3EndpointEl.value      = s.endpoint;
  s3RegionEl.value        = s.region;
  s3BucketEl.value        = s.bucket;
  s3AccessKeyEl.value     = s.accessKeyId;
  s3SecretKeyEl.value     = s.secretAccessKey;
  s3PathPrefixEl.value    = s.pathPrefix ?? '';
  s3PublicUrlBaseEl.value = s.publicUrlBase ?? '';
  toggleS3Fieldset();
}

function toggleS3Fieldset(): void {
  s3FieldsetEl.hidden = imagesProviderEl.value !== 's3';
}

function validateS3(s: S3HostingSettings): string | null {
  if (!s.endpoint) return t('validate_s3_endpoint_required');
  if (!s.region)   return t('validate_s3_region_required');
  if (!s.bucket)   return t('validate_s3_bucket_required');
  if (!s.accessKeyId)     return t('validate_s3_access_key_required');
  if (!s.secretAccessKey) return t('validate_s3_secret_key_required');
  try { new URL(s.endpoint); }
  catch { return t('validate_s3_endpoint_invalid'); }
  if (s.publicUrlBase) {
    try { new URL(s.publicUrlBase); }
    catch { return t('validate_s3_public_url_invalid'); }
  }
  return null;
}

function flashImages(message: string, kind: 'ok' | 'err'): void {
  imagesStatusEl.textContent = message;
  imagesStatusEl.className = `status status--${kind}`;
  window.setTimeout(() => {
    imagesStatusEl.textContent = '';
    imagesStatusEl.className = 'status';
  }, 2400);
}

imagesProviderEl.addEventListener('change', toggleS3Fieldset);

imagesForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const hosting = readImagesForm();
  if (hosting.provider === 's3') {
    const err = validateS3(hosting.s3!);
    if (err) { flashImages(err, 'err'); return; }
  }
  const current = await getSettings();
  await saveSettings({ ...current, imageHosting: hosting });
  flashImages(t('btn_saved'), 'ok');
});

imagesClearBtn.addEventListener('click', async () => {
  fillImagesForm({ provider: 'github' });
  imagesTestResultEl.hidden = true;
  const current = await getSettings();
  const { imageHosting: _drop, ...rest } = current;
  void _drop;
  await saveSettings(rest as Settings);
  flashImages(t('btn_cleared'), 'ok');
});

imagesTestBtn.addEventListener('click', async () => {
  const hosting = readImagesForm();
  if (hosting.provider !== 's3' || !hosting.s3) {
    flashImages(t('images_test_need_s3'), 'err');
    return;
  }
  const err = validateS3(hosting.s3);
  if (err) { flashImages(err, 'err'); return; }

  imagesTestBtn.disabled = true;
  imagesTestBtn.textContent = t('btn_testing');
  imagesTestResultEl.hidden = false;
  imagesTestResultEl.className = 'test-result';
  imagesTestResultEl.textContent = t('opt_test_connecting');
  try {
    const r = await testS3Connection(hosting.s3);
    if (r.ok) {
      imagesTestResultEl.className = 'test-result test-result--ok';
      imagesTestResultEl.innerHTML = `
        <div><strong>${t('images_test_ok')}</strong></div>
        <div class="test-result__row">
          <span class="test-result__key">${t('images_test_url')}</span>
          <span class="test-result__value"><a class="popup__save-link" href="${escapeHtml(r.url)}" target="_blank" rel="noopener">${escapeHtml(r.url)}</a></span>
        </div>
        <div class="test-result__row">
          <span class="test-result__key"></span>
          <span class="test-result__value">${t('images_test_hint_delete')}</span>
        </div>`;
    } else {
      imagesTestResultEl.className = 'test-result test-result--err';
      imagesTestResultEl.textContent = describeS3Error(r.reason, r.message, r.status);
    }
  } finally {
    imagesTestBtn.disabled = false;
    imagesTestBtn.textContent = t('btn_test_upload');
  }
});

function describeS3Error(reason: string, message: string, status?: number): string {
  switch (reason) {
    case 'auth':    return t('images_test_fail_auth');
    case 'timeout': return t('images_test_fail_timeout');
    case 'network': return t('images_test_fail_network', [message]);
    case 'http':    return t('images_test_fail_http', [String(status ?? '?'), message]);
    default:        return t('images_test_fail_other', [message]);
  }
}

void getSettings().then((s) => {
  fillForm(s);
  fillLLMForm(s.llm);
  fillImagesForm(s.imageHosting);
});
