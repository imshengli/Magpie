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

// ─── DOM refs ──────────────────────────────────────────────────────────────

const configEl              = byId<HTMLElement>('config');
const stepperEl             = byId<HTMLElement>('stepper');
const confettiEl            = byId<HTMLElement>('confetti');

// Step 1: Extract
const startExtractBtn       = byId<HTMLButtonElement>('startExtract');
const extractProgressText   = byId<HTMLElement>('extractProgressText');
const resultEl              = byId<HTMLElement>('result');
const tagsList              = byId<HTMLElement>('tagsList');
const tagInput              = byId<HTMLInputElement>('tagInput');
const previewEl             = byId<HTMLElement>('preview');
const copyBtn               = byId<HTMLButtonElement>('copy');
const goSaveBtn             = byId<HTMLButtonElement>('goSave');
const extractErrorEl        = byId<HTMLElement>('extractError');
const retryExtractBtn       = byId<HTMLButtonElement>('retryExtract');

// Step 2: Upload
const uploadProgressText    = byId<HTMLElement>('uploadProgressText');
const uploadErrorEl         = byId<HTMLElement>('uploadError');
const retryUploadBtn        = byId<HTMLButtonElement>('retryUpload');

// Step 3: Result
const saveResultEl          = byId<HTMLElement>('saveResult');
const captureAnotherBtn     = byId<HTMLButtonElement>('captureAnother');

const openOptionsBtn        = byId<HTMLButtonElement>('openOptions');

function byId<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

// ─── Module state ──────────────────────────────────────────────────────────

let lastSettings: Settings | null = null;
let lastArticle: CapturedArticle | null = null;
let currentTags: string[] = [];
let operationInFlight = false;

const STAGE_LABEL: Record<ProgressStage, string> = {
  extracting:       t('prog_extracting'),
  fetching_images:  t('prog_fetching_images'),
  converting:       t('prog_converting'),
  translating:      t('prog_translating'),
  resolving_path:   t('prog_resolving_path'),
  uploading_blobs:  t('prog_uploading_blobs'),
  creating_tree:    t('prog_creating_tree'),
  creating_commit:  t('prog_creating_commit'),
  updating_ref:     t('prog_updating_ref'),
};

// ─── Stepper + panels ──────────────────────────────────────────────────────
//
// 3 visible dots + 3 panels — backend's 9 stages collapse into:
//   extract : extracting | fetching_images | converting
//   upload  : translating | resolving_path | uploading_blobs
//             | creating_tree | creating_commit | updating_ref   → 🎉
//   result  : terminal display only (no backend stage)
//
// Only the current step's panel is visible; only the current sub-state
// inside that panel is visible.

type StepName  = 'extract' | 'upload' | 'result';
type PanelState = 'pending' | 'active' | 'done' | 'error';

const STEP_ORDER: StepName[] = ['extract', 'upload', 'result'];

const STAGE_TO_STEP: Record<ProgressStage, Exclude<StepName, 'result'>> = {
  extracting:       'extract',
  fetching_images:  'extract',
  converting:       'extract',
  translating:      'upload',
  resolving_path:   'upload',
  uploading_blobs:  'upload',
  creating_tree:    'upload',
  creating_commit:  'upload',
  updating_ref:     'upload',
};

function setStepperState(name: StepName, state: PanelState): void {
  const el = stepperEl.querySelector<HTMLElement>(`.stepper__step[data-step="${name}"]`);
  if (!el) return;
  el.classList.remove(
    'stepper__step--active',
    'stepper__step--done',
    'stepper__step--error',
  );
  if (state === 'active' || state === 'done' || state === 'error') {
    el.classList.add(`stepper__step--${state}`);
  }
}

function showPanel(name: StepName): void {
  document.querySelectorAll<HTMLElement>('.panel').forEach((p) => {
    p.classList.toggle('panel--current', p.dataset.panel === name);
  });
}

function setPanelState(panel: StepName, state: PanelState): void {
  const root = document.querySelector<HTMLElement>(`.panel[data-panel="${panel}"]`);
  if (!root) return;
  root.querySelectorAll<HTMLElement>('.panel__state').forEach((s) => {
    s.classList.toggle('panel__state--current', s.dataset.state === state);
  });
}

function applyProgressText(stage: ProgressStage, current?: number, total?: number): void {
  const label = STAGE_LABEL[stage] ?? stage;
  const text = (typeof current === 'number' && typeof total === 'number' && total > 0)
    ? `${label} ${current}/${total}`
    : `${label}…`;
  const step = STAGE_TO_STEP[stage];
  if (step === 'extract')      extractProgressText.textContent = text;
  else if (step === 'upload')  uploadProgressText.textContent  = text;
}

function resetWizard(): void {
  STEP_ORDER.forEach((s) => setStepperState(s, 'pending'));
  setPanelState('extract', 'pending');
  showPanel('extract');
  lastArticle = null;
  currentTags = [];
}

// ─── Confetti ──────────────────────────────────────────────────────────────

const CONFETTI_COLORS = ['#4caf50', '#42a5f5', '#ffca28', '#ef5350', '#ab47bc', '#26c6da'];

function spawnConfetti(count = 32): void {
  const popupWidth = document.body.clientWidth || 380;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti__piece';
    const left     = Math.random() * popupWidth;
    const drift    = (Math.random() - 0.5) * 240;
    const spin     = Math.random() * 720 - 360;
    const duration = 1.2 + Math.random() * 1.0;
    const delay    = Math.random() * 0.25;
    piece.style.left       = `${left}px`;
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length] ?? '#4caf50';
    piece.style.setProperty('--drift',    `${drift}px`);
    piece.style.setProperty('--spin',     `${spin}deg`);
    piece.style.setProperty('--duration', `${duration}s`);
    piece.style.setProperty('--delay',    `${delay}s`);
    piece.addEventListener('animationend', () => piece.remove(), { once: true });
    frag.appendChild(piece);
  }
  confettiEl.appendChild(frag);
}

// ─── Renderers ─────────────────────────────────────────────────────────────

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
  refreshSaveButton();
}

function refreshSaveButton(): void {
  goSaveBtn.disabled = !(lastArticle && lastSettings && isConfigured(lastSettings));
}

function renderArticle(a: CapturedArticle): void {
  resultEl.innerHTML = formatArticle(a);
  lastArticle = a;
  currentTags = [...a.tags];
  renderTags();
  renderPreview();
  refreshSaveButton();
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
  if (!value || value.length > 40 || currentTags.includes(value)) return;
  currentTags.push(value);
  renderTags();
  renderPreview();
}

function renderPreview(): void {
  if (!lastArticle) return;
  const yamlTags = currentTags.length === 0
    ? '[]'
    : `[${currentTags.map((tag) => JSON.stringify(tag)).join(', ')}]`;
  const updatedFrontmatter = lastArticle.frontmatter.replace(/^tags: .*$/m, `tags: ${yamlTags}`);
  const updatedDocument    = `${updatedFrontmatter}\n\n${lastArticle.markdown}\n`;
  previewEl.textContent    = truncate(updatedDocument, 1200);
}

function formatArticle(a: CapturedArticle): string {
  const stats = a.imageStats;
  const imgSummary = stats.total === 0
    ? t('unit_images_zero')
    : stats.failed > 0
      ? t('unit_images_summary_with_failed', [String(stats.succeeded), String(stats.total), String(stats.failed)])
      : t('unit_images_summary', [String(stats.succeeded), String(stats.total)]);
  const rows: Array<[string, string]> = [
    [t('row_title'),           escapeHtml(a.title)],
    [t('row_author'),          escapeHtml(a.byline ?? '—')],
    [t('row_text_length'),     t('unit_chars', [String(a.textLength)])],
    [t('row_markdown_length'), t('unit_chars', [String(a.markdown.length)])],
    [t('row_images'),          imgSummary],
    [t('row_lang'),            escapeHtml(a.lang ?? '—')],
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

function renderSaveSuccess(r: SaveResult): void {
  saveResultEl.innerHTML = formatSave(r);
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
      case '&':  return '&amp;';
      case '<':  return '&lt;';
      case '>':  return '&gt;';
      case '"':  return '&quot;';
      default:   return '&#39;';
    }
  });
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}\n\n... [+${text.length - max} chars]`;
}

// ─── Flow handlers ─────────────────────────────────────────────────────────

// When set, the retry button reloads the active tab instead of re-running
// the extract pipeline (the previous attempt failed because the content
// script wasn't reachable — only a page reload can recover).
let extractNeedsPageReload = false;

function showExtractError(message: string): void {
  // Special-case: the "no response" error means the content script never
  // answered — usually a freshly-loaded page or one that's been idle long
  // enough for the service worker to drop it. Refreshing the page is the
  // only reliable fix.
  if (message === t('err_no_response')) {
    extractNeedsPageReload = true;
    extractErrorEl.textContent = t('hint_refresh_page');
    retryExtractBtn.textContent = t('btn_refresh_page');
  } else {
    extractNeedsPageReload = false;
    extractErrorEl.textContent = message;
    retryExtractBtn.textContent = t('btn_retry');
  }
  setStepperState('extract', 'error');
  setPanelState('extract', 'error');
}

async function runExtract(): Promise<void> {
  showPanel('extract');
  setPanelState('extract', 'active');
  setStepperState('extract', 'active');
  setStepperState('upload',  'pending');
  setStepperState('result',  'pending');
  extractProgressText.textContent = `${t('prog_extracting')}…`;
  operationInFlight = true;
  try {
    const response = (await chrome.runtime.sendMessage({ type: 'CAPTURE_TAB' })) as CaptureResponse;
    if (response.ok) {
      extractNeedsPageReload = false;
      renderArticle(response.data);
      setStepperState('extract', 'done');
      setPanelState('extract', 'done');
    } else {
      showExtractError(response.error);
    }
  } catch (err) {
    showExtractError(err instanceof Error ? err.message : String(err));
  } finally {
    operationInFlight = false;
  }
}

async function reloadActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) {
    await chrome.tabs.reload(tab.id);
    window.close();
  }
}

async function runSave(): Promise<void> {
  if (!lastArticle) return;
  showPanel('upload');
  setPanelState('upload', 'active');
  setStepperState('upload', 'active');
  uploadProgressText.textContent = `${t('panel_uploading')}`;
  operationInFlight = true;
  try {
    let slugTitle: string | undefined;
    if (hasChinese(lastArticle.title) && isTranslatorAvailable()) {
      uploadProgressText.textContent = `${t('prog_translating')}…`;
      slugTitle = (await translateChineseToEnglish(lastArticle.title)) ?? undefined;
    }
    uploadProgressText.textContent = `${t('prog_resolving_path')}…`;
    const response = (await chrome.runtime.sendMessage({
      type: 'SAVE_TO_GITHUB',
      tags: currentTags,
      slugTitle,
    })) as SaveResponse;
    if (response.ok) {
      setStepperState('upload', 'done');
      renderSaveSuccess(response.data);
      setStepperState('result', 'done');
      showPanel('result');
      setPanelState('result', 'done');
      spawnConfetti();
    } else {
      uploadErrorEl.textContent = response.error;
      setStepperState('upload', 'error');
      setPanelState('upload', 'error');
    }
  } catch (err) {
    uploadErrorEl.textContent = err instanceof Error ? err.message : String(err);
    setStepperState('upload', 'error');
    setPanelState('upload', 'error');
  } finally {
    operationInFlight = false;
  }
}

// ─── Wiring ────────────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'PROGRESS' && operationInFlight) {
    const p = msg as ProgressEvent;
    applyProgressText(p.stage, p.current, p.total);
  }
});

startExtractBtn.addEventListener('click', () => { void runExtract(); });
retryExtractBtn.addEventListener('click', () => {
  if (extractNeedsPageReload) { void reloadActiveTab(); }
  else { void runExtract(); }
});

goSaveBtn.addEventListener('click', () => { void runSave(); });
retryUploadBtn.addEventListener('click', () => { void runSave(); });

captureAnotherBtn.addEventListener('click', () => { resetWizard(); });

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
  const updatedFrontmatter = lastArticle.frontmatter.replace(/^tags: .*$/m, `tags: ${yamlTags}`);
  const fullDocument       = `${updatedFrontmatter}\n\n${lastArticle.markdown}\n`;
  await navigator.clipboard.writeText(fullDocument);
  const original = copyBtn.textContent;
  copyBtn.textContent = t('pop_copied');
  window.setTimeout(() => { copyBtn.textContent = original; }, 1500);
});

openOptionsBtn.title = t('pop_settings_link');
openOptionsBtn.setAttribute('aria-label', t('pop_settings_link'));
openOptionsBtn.addEventListener('click', () => { chrome.runtime.openOptionsPage(); });

onSettingsChanged(renderConfig);
void getSettings().then(renderConfig);

// Initial state: stepper all gray, extract panel showing the "start" button.
resetWizard();
