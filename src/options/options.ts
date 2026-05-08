import { getSettings, saveSettings, clearSettings } from '../lib/storage/settings';
import { EMPTY_SETTINGS, type Settings } from '../types/settings';
import { testConnection, type ConnectionResult } from '../lib/github/test-connection';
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

type Route = 'settings' | 'guide' | 'feedback';
const VALID_ROUTES: readonly Route[] = ['settings', 'guide', 'feedback'] as const;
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

void getSettings().then(fillForm);
