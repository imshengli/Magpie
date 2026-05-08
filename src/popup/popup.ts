import { getSettings, onSettingsChanged } from '../lib/storage/settings';
import { isConfigured, type Settings } from '../types/settings';
import {
  hasChinese,
  isTranslatorAvailable,
  translateChineseToEnglish,
} from '../lib/slug/translate';
import { applyI18n, initI18n, t } from '../lib/i18n';
import type {
  CaptureResponse,
  CapturedArticle,
  ProgressEvent,
  ProgressStage,
  SaveResponse,
  SaveResult,
} from '../lib/messaging/types';

await initI18n();
applyI18n();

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
let operationInFlight = false;

const STAGE_LABEL: Record<ProgressStage, string> = {
  extracting: t('prog_extracting'),
  fetching_images: t('prog_fetching_images'),
  converting: t('prog_converting'),
  translating: t('prog_translating'),
  resolving_path: t('prog_resolving_path'),
  uploading_blobs: t('prog_uploading_blobs'),
  creating_tree: t('prog_creating_tree'),
  creating_commit: t('prog_creating_commit'),
  updating_ref: t('prog_updating_ref'),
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
      <span class="popup__config-label">${t('pop_target_repo')}</span>
      <span class="popup__config-value">${escapeHtml(`${s.owner}/${s.repo} @ ${s.branch}`)}</span>
    `;
  } else {
    configEl.className = 'popup__config popup__config--warn';
    configEl.innerHTML = `
      <span class="popup__config-label">${t('pop_not_configured')}</span>
      <span class="popup__config-value">${t('pop_not_configured_hint')}</span>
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
    tagsList.innerHTML = `<span class="popup__tags-empty">${t('pop_tags_empty')}</span>`;
    return;
  }
  tagsList.innerHTML = currentTags
    .map(
      (tag, i) => `
      <span class="popup__chip">
        ${escapeHtml(tag)}
        <button class="popup__chip-remove" data-idx="${i}">×</button>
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
    : `[${currentTags.map((tag) => JSON.stringify(tag)).join(', ')}]`;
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
    ? t('unit_images_zero')
    : stats.failed > 0
      ? t('unit_images_summary_with_failed', [String(stats.succeeded), String(stats.total), String(stats.failed)])
      : t('unit_images_summary', [String(stats.succeeded), String(stats.total)]);
  const rows: Array<[string, string]> = [
    [t('row_title'), escapeHtml(a.title)],
    [t('row_author'), escapeHtml(a.byline ?? '—')],
    [t('row_text_length'), t('unit_chars', [String(a.textLength)])],
    [t('row_markdown_length'), t('unit_chars', [String(a.markdown.length)])],
    [t('row_images'), imgSummary],
    [t('row_lang'), escapeHtml(a.lang ?? '—')],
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
    <div class="popup__save-title">${t('pop_save_success')}</div>
    <div class="popup__save-row">
      <span class="popup__save-key">${t('pop_save_dir')}</span>
      <span class="popup__save-value">${escapeHtml(r.folderPath)}</span>
    </div>
    <div class="popup__save-row">
      <span class="popup__save-key">${t('pop_save_files')}</span>
      <span class="popup__save-value">${t('unit_files_with_images', [String(r.filesCommitted), String(r.imagesIncluded)])}</span>
    </div>
    <div class="popup__save-row">
      <span class="popup__save-key">${t('pop_save_commit')}</span>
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
  captureBtn.textContent = t('pop_capturing');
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
    captureBtn.textContent = t('pop_capture_btn');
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
  saveBtn.textContent = t('pop_saving');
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
    saveBtn.textContent = t('pop_save_btn');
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
    : `[${currentTags.map((tag) => JSON.stringify(tag)).join(', ')}]`;
  const updatedFrontmatter = lastArticle.frontmatter.replace(
    /^tags: .*$/m,
    `tags: ${yamlTags}`,
  );
  const fullDocument = `${updatedFrontmatter}\n\n${lastArticle.markdown}\n`;
  await navigator.clipboard.writeText(fullDocument);
  const original = copyBtn.textContent;
  copyBtn.textContent = t('pop_copied');
  window.setTimeout(() => { copyBtn.textContent = original; }, 1500);
});

openOptionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

onSettingsChanged(renderConfig);

void getSettings().then(renderConfig);
