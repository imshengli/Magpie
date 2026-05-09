import { getSettings, saveSettings, clearSettings } from '../lib/storage/settings';
import {
  EMPTY_SETTINGS,
  EMPTY_LLM_SETTINGS,
  type Settings,
  type LLMSettings,
  type LLMProvider,
} from '../types/settings';
import { testConnection, type ConnectionResult } from '../lib/github/test-connection';
import { createClient as createLLMClient } from '../lib/llm/client';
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

type Route = 'about' | 'settings' | 'ai' | 'guide' | 'feedback';
const VALID_ROUTES: readonly Route[] = ['about', 'settings', 'ai', 'guide', 'feedback'] as const;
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

const PROVIDER_DEFAULTS: Record<LLMProvider, { baseUrl: string; model: string }> = {
  openai:    { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  anthropic: { baseUrl: 'https://api.anthropic.com', model: 'claude-haiku-4-5' },
};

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
  // Strip llm key entirely so the next save returns to the "no LLM" state
  const { llm: _drop, ...rest } = current;
  void _drop;
  await saveSettings(rest as Settings);
  flashLLM(t('btn_cleared'), 'ok');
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

void getSettings().then((s) => {
  fillForm(s);
  fillLLMForm(s.llm);
});
