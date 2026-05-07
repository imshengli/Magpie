import { getSettings, onSettingsChanged } from '../lib/storage/settings';
import { isConfigured, type Settings } from '../types/settings';
import {
  hasChinese,
  isTranslatorAvailable,
  translateChineseToEnglish,
} from '../lib/slug/translate';
import type {
  CaptureResponse,
  CapturedArticle,
  ProgressEvent,
  ProgressStage,
  SaveResponse,
  SaveResult,
} from '../lib/messaging/types';

const configEl = document.getElementById('config') as HTMLElement;
const captureBtn = document.getElementById('capture') as HTMLButtonElement;
const saveBtn = document.getElementById('save') as HTMLButtonElement;
const progressEl = document.getElementById('progress') as HTMLElement;
const progressText = document.getElementById('progressText') as HTMLElement;
const progressFill = document.getElementById('progressFill') as HTMLElement;
const resultEl = document.getElementById('result') as HTMLElement;
const tagsSection = document.getElementById('tagsSection') as HTMLElement;
const tagsList = document.getElementById('tagsList') as HTMLElement;
const tagInput = document.getElementById('tagInput') as HTMLInputElement;
const saveResultEl = document.getElementById('saveResult') as HTMLElement;
const previewWrap = document.getElementById('previewWrap') as HTMLElement;
const previewEl = document.getElementById('preview') as HTMLElement;
const copyBtn = document.getElementById('copy') as HTMLButtonElement;
const openOptionsBtn = document.getElementById('openOptions') as HTMLButtonElement;

let lastSettings: Settings | null = null;
let lastArticle: CapturedArticle | null = null;
let currentTags: string[] = [];
// Guard against stale PROGRESS events arriving after a task completes.
// chrome.runtime.sendMessage broadcasts and sendResponse callbacks are not
// guaranteed to be ordered, so a final PROGRESS may land after the success
// response and re-show the progress bar otherwise.
let operationInFlight = false;

const STAGE_LABEL: Record<ProgressStage, string> = {
  extracting: '提取页面内容',
  fetching_images: '下载图片',
  converting: '转换 Markdown',
  translating: '翻译标题（首次会下载模型）',
  resolving_path: '检查路径冲突',
  uploading_blobs: '上传文件到 GitHub',
  creating_tree: '创建目录树',
  creating_commit: '创建 commit',
  updating_ref: '推送分支',
};

function updateSaveButton(): void {
  saveBtn.disabled = !(lastArticle && lastSettings && isConfigured(lastSettings));
}

function showProgress(p: ProgressEvent): void {
  progressEl.hidden = false;
  const label = STAGE_LABEL[p.stage] ?? p.stage;
  if (typeof p.current === 'number' && typeof p.total === 'number' && p.total > 0) {
    progressText.textContent = `${label} ${p.current}/${p.total}`;
    const pct = Math.min(100, Math.round((p.current / p.total) * 100));
    progressFill.classList.remove('popup__progress-fill--indeterminate');
    progressFill.style.width = `${pct}%`;
  } else {
    progressText.textContent = `${label}…`;
    progressFill.classList.add('popup__progress-fill--indeterminate');
    progressFill.style.width = '';
  }
}

function hideProgress(): void {
  progressEl.hidden = true;
  progressFill.classList.remove('popup__progress-fill--indeterminate');
  progressFill.style.width = '0%';
}

function renderConfig(s: Settings): void {
  lastSettings = s;
  if (isConfigured(s)) {
    configEl.className = 'popup__config popup__config--ok';
    configEl.innerHTML = `
      <span class="popup__config-label">目标仓库</span>
      <span class="popup__config-value">${escapeHtml(`${s.owner}/${s.repo} @ ${s.branch}`)}</span>
    `;
  } else {
    configEl.className = 'popup__config popup__config--warn';
    configEl.innerHTML = `
      <span class="popup__config-label">尚未配置</span>
      <span class="popup__config-value">提取功能可用，但保存到 GitHub 需要先配置</span>
    `;
  }
  updateSaveButton();
}

function renderResult(response: CaptureResponse): void {
  resultEl.hidden = false;
  if (!response.ok) {
    resultEl.className = 'popup__result popup__result--err';
    resultEl.textContent = response.error;
    previewWrap.hidden = true;
    tagsSection.hidden = true;
    lastArticle = null;
    currentTags = [];
    updateSaveButton();
    return;
  }
  resultEl.className = 'popup__result popup__result--ok';
  resultEl.innerHTML = formatArticle(response.data);
  lastArticle = response.data;
  currentTags = [...response.data.tags];
  renderTags();
  renderPreview();
  previewWrap.hidden = false;
  tagsSection.hidden = false;
  updateSaveButton();
}

function renderTags(): void {
  if (currentTags.length === 0) {
    tagsList.innerHTML = '<span class="popup__tags-empty">暂无标签 — 在下方输入框添加</span>';
    return;
  }
  tagsList.innerHTML = currentTags
    .map(
      (tag, i) => `
      <span class="popup__chip">
        ${escapeHtml(tag)}
        <button class="popup__chip-remove" data-idx="${i}" title="删除">×</button>
      </span>
    `,
    )
    .join('');
  tagsList.querySelectorAll<HTMLButtonElement>('.popup__chip-remove').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.getAttribute('data-idx') ?? -1);
      if (idx >= 0) {
        currentTags.splice(idx, 1);
        renderTags();
        renderPreview();
      }
    });
  });
}

function addTag(raw: string): void {
  const value = raw.trim();
  if (!value) return;
  if (value.length > 40) return;
  if (currentTags.includes(value)) return;
  currentTags.push(value);
  renderTags();
  renderPreview();
}

function renderPreview(): void {
  if (!lastArticle) return;
  const yamlTags = currentTags.length === 0
    ? '[]'
    : `[${currentTags.map((t) => JSON.stringify(t)).join(', ')}]`;
  // Replace the tags line in cached frontmatter so preview reflects edits.
  const updatedFrontmatter = lastArticle.frontmatter.replace(
    /^tags: .*$/m,
    `tags: ${yamlTags}`,
  );
  const updatedDocument = `${updatedFrontmatter}\n\n${lastArticle.markdown}\n`;
  previewEl.textContent = truncate(updatedDocument, 1200);
}

function formatArticle(a: CapturedArticle): string {
  const stats = a.imageStats;
  const imgSummary = stats.total === 0
    ? '0 张'
    : `${stats.succeeded}/${stats.total} 成功${stats.failed > 0 ? `（${stats.failed} 失败）` : ''}`;
  const rows: Array<[string, string]> = [
    ['标题', escapeHtml(a.title)],
    ['作者', escapeHtml(a.byline ?? '—')],
    ['正文长度', `${a.textLength} 字符`],
    ['Markdown', `${a.markdown.length} 字符`],
    ['图片', imgSummary],
    ['语言', escapeHtml(a.lang ?? '—')],
  ];
  return rows
    .map(
      ([k, v]) => `
    <div class="popup__result-row">
      <span class="popup__result-key">${k}</span>
      <span class="popup__result-value">${v}</span>
    </div>
  `,
    )
    .join('');
}

function renderSave(response: SaveResponse): void {
  saveResultEl.hidden = false;
  if (!response.ok) {
    saveResultEl.className = 'popup__save popup__save--err';
    saveResultEl.textContent = response.error;
    return;
  }
  saveResultEl.className = 'popup__save popup__save--ok';
  saveResultEl.innerHTML = formatSave(response.data);
}

function formatSave(r: SaveResult): string {
  const shortSha = r.commitSha.slice(0, 7);
  return `
    <div class="popup__save-title">✓ 已提交到 GitHub</div>
    <div class="popup__save-row">
      <span class="popup__save-key">目录</span>
      <span class="popup__save-value">${escapeHtml(r.folderPath)}</span>
    </div>
    <div class="popup__save-row">
      <span class="popup__save-key">文件数</span>
      <span class="popup__save-value">${r.filesCommitted}（含 ${r.imagesIncluded} 张图）</span>
    </div>
    <div class="popup__save-row">
      <span class="popup__save-key">Commit</span>
      <a class="popup__save-link" href="${escapeHtml(r.htmlUrl)}" target="_blank" rel="noopener">${escapeHtml(shortSha)} →</a>
    </div>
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

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}\n\n... [+${text.length - max} chars]`;
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'PROGRESS' && operationInFlight) {
    showProgress(msg as ProgressEvent);
  }
});

captureBtn.addEventListener('click', async () => {
  captureBtn.disabled = true;
  captureBtn.textContent = '提取中…';
  resultEl.hidden = true;
  previewWrap.hidden = true;
  tagsSection.hidden = true;
  saveResultEl.hidden = true;
  operationInFlight = true;
  showProgress({ type: 'PROGRESS', stage: 'extracting' });
  try {
    const response = (await chrome.runtime.sendMessage({ type: 'CAPTURE_TAB' })) as CaptureResponse;
    renderResult(response);
  } catch (err) {
    renderResult({ ok: false, error: err instanceof Error ? err.message : String(err) });
  } finally {
    operationInFlight = false;
    hideProgress();
    captureBtn.disabled = false;
    captureBtn.textContent = '提取并转换';
  }
});

async function maybeTranslateTitle(title: string): Promise<string | undefined> {
  if (!hasChinese(title)) return undefined;
  if (!isTranslatorAvailable()) return undefined;
  showProgress({ type: 'PROGRESS', stage: 'translating' });
  const translated = await translateChineseToEnglish(title);
  return translated ?? undefined;
}

saveBtn.addEventListener('click', async () => {
  if (!lastArticle) return;
  saveBtn.disabled = true;
  const original = saveBtn.textContent;
  saveBtn.textContent = '保存中…';
  saveResultEl.hidden = true;
  operationInFlight = true;
  try {
    const slugTitle = await maybeTranslateTitle(lastArticle.title);
    showProgress({ type: 'PROGRESS', stage: 'resolving_path' });
    const response = (await chrome.runtime.sendMessage({
      type: 'SAVE_TO_GITHUB',
      tags: currentTags,
      slugTitle,
    })) as SaveResponse;
    renderSave(response);
  } catch (err) {
    renderSave({ ok: false, error: err instanceof Error ? err.message : String(err) });
  } finally {
    operationInFlight = false;
    hideProgress();
    saveBtn.textContent = original;
    updateSaveButton();
  }
});

tagInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    addTag(tagInput.value);
    tagInput.value = '';
  }
});

copyBtn.addEventListener('click', async () => {
  if (!lastArticle) return;
  const yamlTags = currentTags.length === 0
    ? '[]'
    : `[${currentTags.map((t) => JSON.stringify(t)).join(', ')}]`;
  const updatedFrontmatter = lastArticle.frontmatter.replace(
    /^tags: .*$/m,
    `tags: ${yamlTags}`,
  );
  const fullDocument = `${updatedFrontmatter}\n\n${lastArticle.markdown}\n`;
  await navigator.clipboard.writeText(fullDocument);
  const original = copyBtn.textContent;
  copyBtn.textContent = '已复制 ✓';
  window.setTimeout(() => { copyBtn.textContent = original; }, 1500);
});

openOptionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

onSettingsChanged(renderConfig);

void getSettings().then(renderConfig);
