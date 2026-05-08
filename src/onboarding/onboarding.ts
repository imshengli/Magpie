import { getSettings, saveSettings } from '../lib/storage/settings';
import { type Settings } from '../types/settings';
import { testConnection, type ConnectionResult } from '../lib/github/test-connection';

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
  if (!s.owner) return 'Owner 不能为空';
  if (!s.repo) return 'Repository 不能为空';
  if (!s.branch) return 'Branch 不能为空';
  if (!s.token) return 'Token 不能为空';
  if (!/^[\w.-]+$/.test(s.owner)) return 'Owner 含非法字符';
  if (!/^[\w.-]+$/.test(s.repo)) return 'Repo 含非法字符';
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
    testResult.textContent = result.error ?? '未知错误';
    testStatus.textContent = '✗ 失败';
    testStatus.className = 'ob__test-status ob__test-status--err';
    saveAndContinueBtn.disabled = true;
    return;
  }
  testResult.className = 'ob__test-detail';
  const branchLine = result.branchExists
    ? `${escapeHtml(result.configuredBranch ?? '')} 存在 ✓`
    : `${escapeHtml(result.configuredBranch ?? '')} 不存在 ✗（保存时会失败）`;
  testResult.innerHTML = `
    <div class="ob__test-row"><span class="ob__test-key">用户</span><span class="ob__test-value">${escapeHtml(result.user ?? '')}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">仓库</span><span class="ob__test-value">${escapeHtml(result.repoFullName ?? '')}${result.isPrivate ? ' (private)' : ''}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">默认分支</span><span class="ob__test-value">${escapeHtml(result.defaultBranch ?? '')}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">目标分支</span><span class="ob__test-value">${branchLine}</span></div>
    <div class="ob__test-row"><span class="ob__test-key">写权限</span><span class="ob__test-value">${result.canPush ? '可写 ✓' : '仅可读，无写权限 ✗'}</span></div>
  `;
  testStatus.textContent = '✓ 已连接';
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
  const original = testBtn.textContent;
  testBtn.textContent = '测试中…';
  testStatus.textContent = '';
  testResult.hidden = true;
  try {
    lastTestResult = await testConnection(next);
    renderTest(lastTestResult);
  } finally {
    testBtn.disabled = false;
    testBtn.textContent = original;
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

// On open, prefill form if user already has settings (e.g., revisiting).
void getSettings().then(fillForm);
