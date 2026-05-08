import { getSettings, saveSettings } from '../lib/storage/settings';
import { type Settings } from '../types/settings';
import { testConnection, type ConnectionResult } from '../lib/github/test-connection';
import { applyI18n, initI18n, t } from '../lib/i18n';

await initI18n();
applyI18n();

const TOTAL_STEPS = 4;
let current = 1;
let lastTestResult: ConnectionResult | null = null;

const form = document.getElementById('form') as HTMLFormElement;
const testBtn = document.getElementById('test') as HTMLButtonElement;
const testStatus = document.getElementById('testStatus') as HTMLElement;
const testResult = document.getElementById('testResult') as HTMLElement;
const saveAndContinueBtn = document.getElementById('saveAndContinue') as HTMLButtonElement;
const finishBtn = document.getElementById('finish') as HTMLButtonElement;
const stepIndicators = document.querySelectorAll<HTMLElement>('.ob__step');
const panes = document.querySelectorAll<HTMLElement>('.ob__pane');
const nextBtns = document.querySelectorAll<HTMLButtonElement>('[data-next]');
const prevBtns = document.querySelectorAll<HTMLButtonElement>('[data-prev]');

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
  (form.elements.namedItem('owner') as HTMLInputElement).value = s.owner;
  (form.elements.namedItem('repo') as HTMLInputElement).value = s.repo;
  (form.elements.namedItem('branch') as HTMLInputElement).value = s.branch;
  (form.elements.namedItem('token') as HTMLInputElement).value = s.token;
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

function gotoStep(step: number): void {
  current = Math.max(1, Math.min(TOTAL_STEPS, step));
  panes.forEach((p) => {
    p.hidden = Number(p.dataset['pane']) !== current;
  });
  stepIndicators.forEach((el) => {
    const n = Number(el.dataset['step']);
    el.classList.toggle('ob__step--active', n === current);
    el.classList.toggle('ob__step--done', n < current);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderTest(result: ConnectionResult): void {
  testResult.hidden = false;
  if (!result.ok) {
    testResult.className = 'ob__test-detail ob__test-detail--err';
    testResult.textContent = result.error ?? '';
    testStatus.textContent = '✗';
    testStatus.className = 'ob__test-status ob__test-status--err';
    saveAndContinueBtn.disabled = true;
    return;
  }
  testResult.className = 'ob__test-detail';
  const branchLine = result.branchExists
    ? `${escapeHtml(result.configuredBranch ?? '')} ${t('opt_test_branch_exists')}`
    : `${escapeHtml(result.configuredBranch ?? '')} ${t('opt_test_branch_missing')}`;
  testResult.innerHTML = `
    <div class="ob__test-row"><span class="ob__test-key">${t('opt_test_user')}</span><span class="ob__test-value">${escapeHtml(result.user ?? '')}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">${t('opt_test_repo')}</span><span class="ob__test-value">${escapeHtml(result.repoFullName ?? '')}${result.isPrivate ? ' (private)' : ''}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">${t('opt_test_default_branch')}</span><span class="ob__test-value">${escapeHtml(result.defaultBranch ?? '')}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">${t('opt_test_target_branch')}</span><span class="ob__test-value">${branchLine}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">${t('opt_test_write')}</span><span class="ob__test-value">${result.canPush ? t('opt_test_writable') : t('opt_test_readonly')}</span></div>
  `;
  testStatus.textContent = '✓';
  testStatus.className = 'ob__test-status ob__test-status--ok';
  saveAndContinueBtn.disabled = !(result.branchExists && result.canPush);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

nextBtns.forEach((b) => b.addEventListener('click', () => gotoStep(current + 1)));
prevBtns.forEach((b) => b.addEventListener('click', () => gotoStep(current - 1)));

testBtn.addEventListener('click', async () => {
  const next = readForm();
  const err = validate(next);
  if (err) {
    testResult.hidden = false;
    testResult.className = 'ob__test-detail ob__test-detail--err';
    testResult.textContent = err;
    testStatus.textContent = '';
    saveAndContinueBtn.disabled = true;
    return;
  }
  testBtn.disabled = true;
  testBtn.textContent = t('btn_testing');
  testStatus.textContent = '';
  testResult.hidden = true;
  try {
    lastTestResult = await testConnection(next);
    renderTest(lastTestResult);
  } finally {
    testBtn.disabled = false;
    testBtn.textContent = t('btn_test_connection');
  }
});

saveAndContinueBtn.addEventListener('click', async () => {
  if (!lastTestResult?.ok) return;
  const next = readForm();
  await saveSettings(next);
  gotoStep(4);
});

finishBtn.addEventListener('click', () => {
  window.close();
});

void getSettings().then(fillForm);
