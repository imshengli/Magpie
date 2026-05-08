import { getSettings, saveSettings, clearSettings } from '../lib/storage/settings';
import { EMPTY_SETTINGS, type Settings } from '../types/settings';
import { testConnection, type ConnectionResult } from '../lib/github/test-connection';

const form = document.getElementById('form') as HTMLFormElement;
const clearBtn = document.getElementById('clear') as HTMLButtonElement;
const testBtn = document.getElementById('test') as HTMLButtonElement;
const statusEl = document.getElementById('status') as HTMLSpanElement;
const testResultEl = document.getElementById('testResult') as HTMLElement;
const openOnboardingBtn = document.getElementById('openOnboarding') as HTMLButtonElement;

openOnboardingBtn.addEventListener('click', () => {
  void chrome.tabs.create({
    url: chrome.runtime.getURL('src/onboarding/onboarding.html'),
  });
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
  (form.elements.namedItem('owner') as HTMLInputElement).value = s.owner;
  (form.elements.namedItem('repo') as HTMLInputElement).value = s.repo;
  (form.elements.namedItem('branch') as HTMLInputElement).value = s.branch;
  (form.elements.namedItem('token') as HTMLInputElement).value = s.token;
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
  if (!s.owner) return 'Owner 不能为空';
  if (!s.repo) return 'Repository 不能为空';
  if (!s.branch) return 'Branch 不能为空';
  if (!s.token) return 'Token 不能为空';
  if (!/^[\w.-]+$/.test(s.owner)) return 'Owner 含非法字符';
  if (!/^[\w.-]+$/.test(s.repo)) return 'Repo 含非法字符';
  return null;
}

function renderTest(result: ConnectionResult): void {
  testResultEl.hidden = false;
  if (!result.ok) {
    testResultEl.className = 'test-result test-result--err';
    testResultEl.textContent = `✗ 连接失败：${result.error ?? '未知错误'}`;
    return;
  }
  testResultEl.className = 'test-result test-result--ok';
  const branchLine = result.branchExists
    ? `${result.configuredBranch} <span class="test-result__value">存在 ✓</span>`
    : `${result.configuredBranch} <span class="test-result__warn">不存在 ✗（保存时会失败）</span>`;
  const writeLine = result.canPush
    ? '可写 ✓'
    : '<span class="test-result__warn">仅可读，无写权限</span>';
  testResultEl.innerHTML = `
    <div><strong>✓ 连接成功</strong></div>
    <div class="test-result__row"><span class="test-result__key">用户</span><span class="test-result__value">${escapeHtml(result.user ?? '')}</span></div>
    <div class="test-result__row"><span class="test-result__key">仓库</span><span class="test-result__value">${escapeHtml(result.repoFullName ?? '')}${result.isPrivate ? ' (private)' : ''}</span></div>
    <div class="test-result__row"><span class="test-result__key">默认分支</span><span class="test-result__value">${escapeHtml(result.defaultBranch ?? '')}</span></div>
    <div class="test-result__row"><span class="test-result__key">目标分支</span><span>${branchLine}</span></div>
    <div class="test-result__row"><span class="test-result__key">写权限</span><span>${writeLine}</span></div>
  `;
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

async function init(): Promise<void> {
  fillForm(await getSettings());
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const next = readForm();
  const err = validate(next);
  if (err) { flash(err, 'err'); return; }
  await saveSettings(next);
  flash('已保存', 'ok');
});

clearBtn.addEventListener('click', async () => {
  await clearSettings();
  fillForm(EMPTY_SETTINGS);
  testResultEl.hidden = true;
  flash('已清空', 'ok');
});

testBtn.addEventListener('click', async () => {
  const next = readForm();
  const err = validate(next);
  if (err) { flash(err, 'err'); return; }
  testBtn.disabled = true;
  const original = testBtn.textContent;
  testBtn.textContent = '测试中…';
  testResultEl.hidden = false;
  testResultEl.className = 'test-result';
  testResultEl.textContent = '正在连接 GitHub…';
  try {
    const result = await testConnection(next);
    renderTest(result);
  } finally {
    testBtn.disabled = false;
    testBtn.textContent = original;
  }
});

void init();
