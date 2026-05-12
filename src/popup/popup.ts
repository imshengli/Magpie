import { getSettings, onSettingsChanged } from '../lib/storage/settings';
import { isConfigured, isLLMEnabled, type Settings } from '../types/settings';
import {
  hasChinese,
  isTranslatorAvailable,
  translateChineseToEnglish,
} from '../lib/slug/translate';
import { applyI18n, initI18n, t } from '../lib/i18n';
import { isInjectableUrl } from '../lib/util/url';
import type {
  CaptureResponse,
  CapturedArticle,
  CapturedFragment,
  EnhanceLLMFragmentResponse,
  EnhanceLLMResponse,
  EnhanceLLMWarning,
  FragmentLastResponse,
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
const startFragmentBtn      = byId<HTMLButtonElement>('startFragment');
const extractProgressText   = byId<HTMLElement>('extractProgressText');
const resultEl              = byId<HTMLElement>('result');
const tagsList              = byId<HTMLElement>('tagsList');
const tagInput              = byId<HTMLInputElement>('tagInput');
const previewEl             = byId<HTMLElement>('preview');
const copyBtn               = byId<HTMLButtonElement>('copy');
// Three mutually exclusive button sets — see updateExtractDoneActions.
const goSaveBtn             = byId<HTMLButtonElement>('goSave');         // AI off
const goAiBtn               = byId<HTMLButtonElement>('goAi');           // AI on, !done
const skipAiBtn             = byId<HTMLButtonElement>('skipAi');         // AI on, !done
const confirmUploadBtn      = byId<HTMLButtonElement>('confirmUpload');  // AI on,  done
const redoAiBtn             = byId<HTMLButtonElement>('redoAi');         // AI on,  done
const extractErrorEl        = byId<HTMLElement>('extractError');
const retryExtractBtn       = byId<HTMLButtonElement>('retryExtract');
const aiWarningsEl          = byId<HTMLElement>('aiWarnings');

// Step 2: AI (only present when AI Boost is enabled)
const aiProgressText        = byId<HTMLElement>('aiProgressText');
const aiErrorEl             = byId<HTMLElement>('aiError');
const retryAiBtn            = byId<HTMLButtonElement>('retryAi');
const skipAiAfterErrorBtn   = byId<HTMLButtonElement>('skipAiAfterError');

// Step 3: Upload
const uploadProgressText    = byId<HTMLElement>('uploadProgressText');
const uploadErrorEl         = byId<HTMLElement>('uploadError');
const retryUploadBtn        = byId<HTMLButtonElement>('retryUpload');

// Step 4: Result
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
/** Slug suggested by the LLM in the AI step — passed to save. */
let aiSlugTitle: string | undefined;
/** True once the AI step has run successfully — flips the action buttons
 *  from [✨ AI 增强 / 跳过] to [✓ 确认上传 / ↺ 重新处理]. */
let aiCompleted = false;
/** 'article' = full-page capture (default), 'fragment' = drag-selected clip.
 *  Drives whether save goes through SAVE_TO_GITHUB or SAVE_FRAGMENT_TO_GITHUB. */
let currentMode: 'article' | 'fragment' = 'article';

const STAGE_LABEL: Record<ProgressStage, string> = {
  extracting:       t('prog_extracting'),
  fetching_images:  t('prog_fetching_images'),
  uploading_to_hosting: t('prog_uploading_to_hosting'),
  converting:       t('prog_converting'),
  llm_processing:   t('prog_llm_processing'),
  llm_format_md:    t('prog_llm_format_md'),
  llm_summary:      t('prog_llm_summary'),
  llm_tags:         t('prog_llm_tags'),
  translating:      t('prog_translating'),
  llm_slug:         t('prog_llm_slug'),
  resolving_path:   t('prog_resolving_path'),
  uploading_blobs:  t('prog_uploading_blobs'),
  creating_tree:    t('prog_creating_tree'),
  creating_commit:  t('prog_creating_commit'),
  updating_ref:     t('prog_updating_ref'),
};

// ─── Stepper + panels ──────────────────────────────────────────────────────
//
// Wizard has 3 or 4 steps depending on whether AI Boost is enabled:
//   AI off : extract → upload → result
//   AI on  : extract → ai → upload → result
//
// LLM stages all map to 'ai' (when AI Boost is on, they only fire after the
// user clicks "AI 增强"; when AI is off, no LLM stages are emitted at all).

type StepName  = 'extract' | 'ai' | 'upload' | 'result';
type PanelState = 'pending' | 'active' | 'done' | 'error';

const STAGE_TO_STEP: Record<ProgressStage, Exclude<StepName, 'result'>> = {
  extracting:       'extract',
  fetching_images:  'extract',
  uploading_to_hosting: 'extract',
  converting:       'extract',
  llm_processing:   'ai',
  llm_format_md:    'ai',
  llm_summary:      'ai',
  llm_tags:         'ai',
  llm_slug:         'ai',
  translating:      'upload',
  resolving_path:   'upload',
  uploading_blobs:  'upload',
  creating_tree:    'upload',
  creating_commit:  'upload',
  updating_ref:     'upload',
};

function aiEnabled(): boolean {
  return isLLMEnabled(lastSettings);
}

function stepOrder(): StepName[] {
  return aiEnabled()
    ? ['extract', 'ai', 'upload', 'result']
    : ['extract', 'upload', 'result'];
}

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

/** Show or hide the AI stepper dot based on the current settings. */
function updateStepperVisibility(): void {
  const aiDot = stepperEl.querySelector<HTMLElement>('.stepper__step[data-step="ai"]');
  if (aiDot) aiDot.hidden = !aiEnabled();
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
  else if (step === 'ai')      aiProgressText.textContent      = text;
  else if (step === 'upload')  uploadProgressText.textContent  = text;
}

function resetWizard(): void {
  stepOrder().forEach((s) => setStepperState(s, 'pending'));
  setPanelState('extract', 'pending');
  showPanel('extract');
  lastArticle = null;
  currentTags = [];
  aiSlugTitle = undefined;
  aiCompleted = false;
  currentMode = 'article';
  renderAiWarnings([]);
  updateExtractDoneActions();
}

const AI_KIND_LABEL: Record<EnhanceLLMWarning['kind'], string> = {
  formatMarkdown: t('ai_kind_format_md'),
  summary:        t('ai_kind_summary'),
  tags:           t('ai_kind_tags'),
  slug:           t('ai_kind_slug'),
};

/** Show or hide the orange warning banner above the result block. Called
 *  after every AI enhance attempt — empty list re-hides any previous notice
 *  so users don't see stale warnings after a successful retry. */
function renderAiWarnings(warnings: EnhanceLLMWarning[]): void {
  if (warnings.length === 0) {
    aiWarningsEl.hidden = true;
    aiWarningsEl.innerHTML = '';
    return;
  }
  const items = warnings
    .map((w) => `${AI_KIND_LABEL[w.kind]}（${escapeHtml(w.message)}）`)
    .join(' · ');
  aiWarningsEl.innerHTML = `
    <div class="popup__warning-title">${t('ai_warnings_title')}</div>
    <div class="popup__warning-list">${items}</div>
  `;
  aiWarningsEl.hidden = false;
}

/** Adapt a CapturedFragment into the same shape the popup's render
 *  helpers expect for CapturedArticle. We never round-trip back, so
 *  the missing fields (byline / suggestedTags) are safe to default. */
function fragmentToArticleShape(frag: CapturedFragment): CapturedArticle {
  return {
    title: frag.title,
    byline: null,
    excerpt: frag.excerpt,
    contentHtml: frag.contentHtml,
    textLength: frag.textLength,
    lang: frag.lang,
    sourceUrl: frag.sourceUrl,
    capturedAt: frag.capturedAt,
    imageUrls: frag.imageUrls,
    suggestedTags: [],
    markdown: frag.markdown,
    frontmatter: frag.frontmatter,
    document: frag.document,
    tags: frag.tags,
    imageStats: frag.imageStats,
  };
}

/** Toggle the action-row buttons in the extract-done panel based on AI state.
 *
 * Three mutually exclusive button sets — every button has one job, no
 * runtime label flipping:
 *   AI off                    : [ Save to GitHub ]                    + [↺]
 *   AI on, AI step not yet run: [ ✨ AI Boost ]   [ Skip AI ]          + [↺]
 *   AI on, AI step done       : [ Upload to GitHub ] [ ↻ Re-run AI ]  + [↺]
 */
function updateExtractDoneActions(): void {
  const ai = aiEnabled();
  goSaveBtn.hidden        = ai;
  goAiBtn.hidden          = !ai || aiCompleted;
  skipAiBtn.hidden        = !ai || aiCompleted;
  confirmUploadBtn.hidden = !ai || !aiCompleted;
  redoAiBtn.hidden        = !ai || !aiCompleted;
}

// ─── Confetti ──────────────────────────────────────────────────────────────

// Magpie palette confetti: 主绿 + 暖琥珀 + 冷蓝。3 色比 6 色更克制，
// 跟 UI 主色一致而不是"通用庆祝模板"。
const CONFETTI_COLORS = ['#4caf50', '#ffc107', '#42a5f5'];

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
  updateExtractDoneActions();
  updateStepperVisibility();
}

function refreshSaveButton(): void {
  const usable = !!(lastArticle && lastSettings && isConfigured(lastSettings));
  goSaveBtn.disabled        = !usable;
  goAiBtn.disabled          = !usable;
  skipAiBtn.disabled        = !usable;
  confirmUploadBtn.disabled = !usable;
  redoAiBtn.disabled        = !usable;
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
  // Reset all later steps to pending state
  for (const s of stepOrder()) setStepperState(s, 'pending');
  setStepperState('extract', 'active');
  extractProgressText.textContent = `${t('prog_extracting')}…`;
  operationInFlight = true;
  aiSlugTitle = undefined;
  aiCompleted = false;
  try {
    const response = (await chrome.runtime.sendMessage({ type: 'CAPTURE_TAB' })) as CaptureResponse;
    if (response.ok) {
      extractNeedsPageReload = false;
      renderArticle(response.data);
      setStepperState('extract', 'done');
      setPanelState('extract', 'done');
      updateExtractDoneActions();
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

/**
 * Run the LLM enhancement chain. On success the popup's lastArticle /
 * currentTags are refreshed from the LLM-enriched article and we hop back
 * to the extract-done panel so the user can review (and edit tags) before
 * confirming the save. The button row is rewritten to [✓ Confirm save] /
 * [↺ Re-run AI].
 */
async function runEnhanceAi(): Promise<void> {
  if (!lastArticle) return;
  showPanel('ai');
  setPanelState('ai', 'active');
  setStepperState('ai', 'active');
  aiProgressText.textContent = `${t('panel_ai_active')}`;
  operationInFlight = true;
  // Clear any leftover warning from a prior attempt — fresh slate per run.
  renderAiWarnings([]);
  try {
    // Both modes return the same shape after adapting fragment → article;
    // the only branch is which background handler we hit.
    const refreshed = currentMode === 'fragment'
      ? await runEnhanceFragment()
      : await runEnhanceArticle();
    if (refreshed.ok) {
      aiSlugTitle = refreshed.slugTitle;
      aiCompleted = true;
      renderArticle(refreshed.article);
      renderAiWarnings(refreshed.warnings);
      setStepperState('ai', 'done');
      // Hop back to the extract-done panel for the user's review/confirm.
      showPanel('extract');
      setPanelState('extract', 'done');
      updateExtractDoneActions();
    } else {
      aiErrorEl.textContent = refreshed.error;
      setStepperState('ai', 'error');
      setPanelState('ai', 'error');
    }
  } catch (err) {
    aiErrorEl.textContent = err instanceof Error ? err.message : String(err);
    setStepperState('ai', 'error');
    setPanelState('ai', 'error');
  } finally {
    operationInFlight = false;
  }
}

type EnhanceOutcome =
  | { ok: true; article: CapturedArticle; slugTitle?: string; warnings: EnhanceLLMWarning[] }
  | { ok: false; error: string };

async function runEnhanceArticle(): Promise<EnhanceOutcome> {
  const r = (await chrome.runtime.sendMessage({ type: 'ENHANCE_LLM' })) as EnhanceLLMResponse;
  return r.ok
    ? { ok: true, article: r.data.article, slugTitle: r.data.slugTitle, warnings: r.data.warnings }
    : { ok: false, error: r.error };
}

async function runEnhanceFragment(): Promise<EnhanceOutcome> {
  const r = (await chrome.runtime.sendMessage({ type: 'ENHANCE_LLM_FRAGMENT' })) as EnhanceLLMFragmentResponse;
  return r.ok
    ? { ok: true, article: fragmentToArticleShape(r.data.fragment), slugTitle: r.data.slugTitle, warnings: r.data.warnings }
    : { ok: false, error: r.error };
}

/**
 * Slug derivation with two tiers (LLM is now handled in the AI step):
 *   1. aiSlugTitle from the AI step (if present)
 *   2. Chrome Translator for Chinese titles
 *   3. undefined → background falls back to pinyin / sanitize
 */
async function deriveSlugTitle(): Promise<string | undefined> {
  if (!lastArticle) return undefined;
  if (aiSlugTitle) return aiSlugTitle;
  if (hasChinese(lastArticle.title) && isTranslatorAvailable()) {
    uploadProgressText.textContent = `${t('prog_translating')}…`;
    const translated = await translateChineseToEnglish(lastArticle.title);
    if (translated) return translated;
  }
  return undefined;
}

async function runSave(): Promise<void> {
  if (!lastArticle) return;
  showPanel('upload');
  setPanelState('upload', 'active');
  setStepperState('upload', 'active');
  uploadProgressText.textContent = `${t('panel_uploading')}`;
  operationInFlight = true;
  try {
    const slugTitle = await deriveSlugTitle();
    uploadProgressText.textContent = `${t('prog_resolving_path')}…`;
    // Fragment clips go to clips/ via SAVE_FRAGMENT_TO_GITHUB; full-page
    // captures go to articles/ via SAVE_TO_GITHUB. The two pipelines are
    // structurally similar, just different cache + path target.
    const saveType = currentMode === 'fragment' ? 'SAVE_FRAGMENT_TO_GITHUB' : 'SAVE_TO_GITHUB';
    const response = (await chrome.runtime.sendMessage({
      type: saveType,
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

// [Select content] — preflight the active tab BEFORE closing the popup,
// since once we close there's no surface to surface errors on. Three
// failure modes worth catching here:
//   1. No active tab (rare, e.g. all windows minimized)
//   2. Page can't host content scripts (chrome://, devtools://, edge://)
//   3. Content script not loaded (page predates extension install)
// On any failure we paint the extract panel's error state and stay open
// so the user can read the message + retry / refresh.
startFragmentBtn.addEventListener('click', () => { void runStartFragment(); });

async function runStartFragment(): Promise<void> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      showExtractError(t('err_no_active_tab'));
      return;
    }
    if (!isInjectableUrl(tab.url)) {
      showExtractError(t('err_not_injectable', [tab.url ?? '?']));
      return;
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { type: 'PING_CONTENT_SCRIPT' });
    } catch {
      // No content script reachable — usually means the page was loaded
      // before the extension was installed/enabled. showExtractError
      // routes err_no_response to the "refresh page" CTA.
      showExtractError(t('err_no_response'));
      return;
    }
    // Preflight passed — kick off and close so the page is fully visible
    // for drag-selection. Background's startFragmentCapture handles the
    // rest; its eventual response is dropped, which is fine because
    // lastFragment is cached and the popup auto-detects it on reopen.
    void chrome.runtime.sendMessage({ type: 'START_FRAGMENT_MODE' }).catch(() => {});
    window.close();
  } catch (err) {
    showExtractError(err instanceof Error ? err.message : String(err));
  }
}

// One concept per button — no runtime semantic flipping.
goSaveBtn.addEventListener('click',        () => { void runSave(); });        // AI off
goAiBtn.addEventListener('click',          () => { void runEnhanceAi(); });   // AI on, !done
skipAiBtn.addEventListener('click',        () => { void runSave(); });        // AI on, !done
confirmUploadBtn.addEventListener('click', () => { void runSave(); });        // AI on,  done
redoAiBtn.addEventListener('click',        () => { void runEnhanceAi(); });   // AI on,  done

retryAiBtn.addEventListener('click',          () => { void runEnhanceAi(); });
skipAiAfterErrorBtn.addEventListener('click', () => { void runSave(); });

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

// Delegated reset wiring — every [data-action="reset"] across the popup
// (extract done, all error states) triggers the same resetWizard().
document.querySelectorAll<HTMLElement>('[data-action="reset"]').forEach((btn) => {
  btn.title = t('btn_reset_wizard');
  btn.setAttribute('aria-label', t('btn_reset_wizard'));
  btn.addEventListener('click', () => { resetWizard(); });
});

onSettingsChanged(renderConfig);
void getSettings().then(renderConfig);

// Initial state: stepper all gray, extract panel showing the "start" button.
resetWizard();

// On open, ask background whether a fragment was just captured (user
// dragged a region on the page, then re-opened the popup). If so, jump
// straight to extract-done so they can review/edit/save it.
void checkForPendingFragment();

async function checkForPendingFragment(): Promise<void> {
  try {
    const r = (await chrome.runtime.sendMessage({ type: 'GET_LAST_FRAGMENT' })) as FragmentLastResponse;
    if (!r?.ok || !r.data) return;
    currentMode = 'fragment';
    renderArticle(fragmentToArticleShape(r.data));
    setStepperState('extract', 'done');
    setPanelState('extract', 'done');
    showPanel('extract');
    updateExtractDoneActions();
  } catch {
    /* SW maybe hibernating — fine, popup just shows default state */
  }
}
