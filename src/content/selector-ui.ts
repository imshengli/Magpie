// Drag-to-select UI injected into the active page. Renders a dark
// overlay, a live rectangle while the user drags, and a mini confirm
// card after release. Resolves with the chosen viewport-coord rect, or
// a cancel reason.
//
// All styles are inline so we don't depend on the page's CSS or a
// separate stylesheet build pipeline. z-index is the max signed-int32
// minus 1 to comfortably outrank any page chrome.

import type { PageRect } from '../lib/messaging/types';

export type SelectorResult =
  | { ok: true; rect: PageRect }
  | { ok: false; reason: 'cancel' | 'too-small' };

const Z_TOP = 2147483646;
const MIN_DIM = 24; // px — anything smaller than 24×24 is treated as accidental click
const ROOT_ID = 'magpie-selector-root';

/** Ensure only one instance is mounted at a time. */
let active = false;

export interface SelectorPrompts {
  hint: string;            // top hint banner text
  confirm: string;         // confirm button label / hover tooltip
  redo: string;            // re-draw button label / hover tooltip
  cancel: string;          // cancel button label / hover tooltip
  tooSmall: string;        // toast when rectangle too small
  capturedToast: string;   // toast after a successful capture
}

// Labels are REQUIRED — selector-ui has no English fallbacks. The caller
// (content/extract.ts) plumbs all 6 strings through i18n via t('sel_*'),
// so localization is enforced at the type system, not at runtime defaults.
export function startSelectorMode(labels: SelectorPrompts): Promise<SelectorResult> {
  if (active) {
    // Re-entry: just bring it down first.
    teardown();
  }
  active = true;

  return new Promise<SelectorResult>((resolve) => {
    const ui = mount(labels);

    let dragging = false;
    let start: { x: number; y: number } | null = null;
    let current: PageRect | null = null;

    const finish = (r: SelectorResult): void => {
      teardown();
      // On success, leave a brief in-page toast — popup is closed so the
      // user otherwise has no reactive feedback. Toast is detached from
      // selector root and self-cleans, no extension permission needed.
      if (r.ok) {
        showDetachedToast(labels.capturedToast, 'success');
      }
      resolve(r);
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        finish({ ok: false, reason: 'cancel' });
      }
    };

    const onMouseDown = (e: MouseEvent): void => {
      // ignore clicks on the confirm card itself
      if ((e.target as HTMLElement)?.closest('.magpie-selector-confirm')) return;
      dragging = true;
      start = { x: e.clientX, y: e.clientY };
      current = { x: e.clientX, y: e.clientY, width: 0, height: 0 };
      ui.rect.style.display = 'block';
      updateRectStyle(ui.rect, current);
      ui.confirm.style.display = 'none';
      e.preventDefault();
    };

    const onMouseMove = (e: MouseEvent): void => {
      if (!dragging || !start) return;
      current = normalizeRect(start.x, start.y, e.clientX, e.clientY);
      updateRectStyle(ui.rect, current);
    };

    const onMouseUp = (e: MouseEvent): void => {
      if (!dragging || !current) return;
      dragging = false;
      if (current.width < MIN_DIM || current.height < MIN_DIM) {
        flashToast(ui.root, labels.tooSmall);
        ui.rect.style.display = 'none';
        current = null;
        return;
      }
      showConfirm(ui, current, labels, {
        onConfirm: () => finish({ ok: true, rect: current! }),
        onRedo: () => {
          ui.rect.style.display = 'none';
          ui.confirm.style.display = 'none';
          current = null;
        },
        onCancel: () => finish({ ok: false, reason: 'cancel' }),
      });
    };

    document.addEventListener('keydown', onKeyDown, true);
    ui.root.addEventListener('mousedown', onMouseDown);
    ui.root.addEventListener('mousemove', onMouseMove);
    ui.root.addEventListener('mouseup', onMouseUp);
  });
}

// ─── DOM construction ──────────────────────────────────────────────────────

interface UiRefs {
  root: HTMLDivElement;
  hint: HTMLDivElement;
  rect: HTMLDivElement;
  confirm: HTMLDivElement;
}

function mount(labels: SelectorPrompts): UiRefs {
  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.setAttribute('data-magpie', 'selector-root');
  Object.assign(root.style, {
    position: 'fixed',
    inset: '0',
    // Root stays transparent — the dimming "spotlight" is provided by the
    // rect's huge box-shadow once the user starts dragging. Before the drag
    // begins, the page is left fully visible so the user can decide what to
    // grab; the cursor + top hint banner already signal selector mode.
    background: 'transparent',
    zIndex: String(Z_TOP),
    cursor: 'crosshair',
    userSelect: 'none',
  });

  const hint = document.createElement('div');
  Object.assign(hint.style, {
    position: 'fixed',
    top: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(26, 36, 56, 0.92)',
    color: '#fff',
    padding: '8px 16px',
    borderRadius: '8px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: '13px',
    fontWeight: '500',
    pointerEvents: 'none',
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)',
  });
  hint.textContent = labels.hint;
  root.appendChild(hint);

  const rect = document.createElement('div');
  Object.assign(rect.style, {
    position: 'fixed',
    border: '2px solid #4caf50',
    // Transparent fill + a 100vmax black box-shadow = "spotlight": the
    // selection shows the live page underneath while everything outside is
    // dimmed. One element, one effect, no extra overlay divs to keep in sync.
    background: 'transparent',
    boxShadow: '0 0 0 100vmax rgba(0, 0, 0, 0.55)',
    pointerEvents: 'none',
    display: 'none',
    boxSizing: 'border-box',
  });
  root.appendChild(rect);

  const confirm = document.createElement('div');
  confirm.className = 'magpie-selector-confirm';
  // Floating toolbar that mirrors the options-page sidebar's visual language:
  // rounded card (8px radius), soft white surface, single drop shadow. The
  // buttons inside follow the .nav-item pattern (icon + label, 6px radius).
  Object.assign(confirm.style, {
    position: 'fixed',
    display: 'none',
    alignItems: 'center',
    gap: '2px',
    padding: '4px',
    background: 'rgba(255, 255, 255, 0.98)',
    borderRadius: '8px',
    boxShadow: '0 4px 14px rgba(0, 0, 0, 0.35)',
    pointerEvents: 'auto',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    zIndex: String(Z_TOP + 1),
  });
  root.appendChild(confirm);

  document.documentElement.appendChild(root);

  return { root, hint, rect, confirm };
}

function teardown(): void {
  document.querySelectorAll(`#${ROOT_ID}`).forEach((el) => el.remove());
  active = false;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function normalizeRect(x1: number, y1: number, x2: number, y2: number): PageRect {
  const x = Math.min(x1, x2);
  const y = Math.min(y1, y2);
  const width = Math.abs(x2 - x1);
  const height = Math.abs(y2 - y1);
  return { x, y, width, height };
}

function updateRectStyle(el: HTMLDivElement, r: PageRect): void {
  el.style.left = `${r.x}px`;
  el.style.top = `${r.y}px`;
  el.style.width = `${r.width}px`;
  el.style.height = `${r.height}px`;
}

interface ConfirmHandlers {
  onConfirm: () => void;
  onRedo: () => void;
  onCancel: () => void;
}

// Lucide-style 18×18 icons — kept inline so we don't depend on the page's CSS.
const ICON_CHECK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
const ICON_REDRAW = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';
const ICON_CANCEL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

function showConfirm(
  ui: UiRefs,
  rect: PageRect,
  labels: SelectorPrompts,
  handlers: ConfirmHandlers,
): void {
  ui.confirm.innerHTML = '';
  // Each button mirrors the options-page .nav-item pattern: 16px icon
  // (opacity 0.75) + 13px label, gap 8px, padding 7px 12px, 6px radius,
  // hover bg rgba(127,127,127,0.08).
  const mkBtn = (icon: string, label: string, onClick: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', label);
    Object.assign(b.style, {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '8px',
      padding: '7px 12px',
      border: 'none',
      borderRadius: '6px',
      background: 'transparent',
      color: '#1a1a1a',
      fontSize: '13px',
      fontWeight: '500',
      fontFamily: 'inherit',
      cursor: 'pointer',
      transition: 'background 0.15s ease',
    });

    const iconSpan = document.createElement('span');
    iconSpan.innerHTML = icon;
    Object.assign(iconSpan.style, {
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: '16px',
      height: '16px',
      flexShrink: '0',
      opacity: '0.75',
    });
    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    b.appendChild(iconSpan);
    b.appendChild(labelSpan);

    b.addEventListener('mouseenter', () => {
      b.style.background = 'rgba(127, 127, 127, 0.10)';
      iconSpan.style.opacity = '1';
    });
    b.addEventListener('mouseleave', () => {
      b.style.background = 'transparent';
      iconSpan.style.opacity = '0.75';
    });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  };

  ui.confirm.appendChild(mkBtn(ICON_CHECK,  labels.confirm, handlers.onConfirm));
  ui.confirm.appendChild(mkBtn(ICON_REDRAW, labels.redo,    handlers.onRedo));
  ui.confirm.appendChild(mkBtn(ICON_CANCEL, labels.cancel,  handlers.onCancel));

  // Render hidden first so we can measure the bar — three 28px buttons +
  // two 6px gaps ≈ 96px wide, but we stay defensive since icon counts may
  // change later.
  ui.confirm.style.visibility = 'hidden';
  ui.confirm.style.display = 'flex';
  const barW = ui.confirm.offsetWidth;
  const barH = ui.confirm.offsetHeight;
  ui.confirm.style.visibility = '';

  // Inside the rectangle, hovering above its bottom edge with a generous
  // gap so it doesn't visually crowd the selection. If the rect is too short
  // to host the bar comfortably, flip it just outside the bottom edge.
  const innerPad = 20;
  const outerGap = 12;
  const viewportPad = 8;
  let left = rect.x + (rect.width - barW) / 2;
  let top: number;
  if (rect.height >= barH + innerPad * 2) {
    top = rect.y + rect.height - barH - innerPad;
  } else {
    top = rect.y + rect.height + outerGap;
  }

  left = Math.max(viewportPad, Math.min(left, window.innerWidth - barW - viewportPad));
  if (top + barH + viewportPad > window.innerHeight) {
    top = Math.max(viewportPad, rect.y - barH - outerGap);
  }

  ui.confirm.style.left = `${left}px`;
  ui.confirm.style.top = `${top}px`;
}

function flashToast(root: HTMLElement, message: string): void {
  const t = buildToast(message, 'error');
  root.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; }, 1200);
  setTimeout(() => { t.remove(); }, 1700);
}

/** Toast that survives selector-root teardown — appended to the document
 *  itself and self-cleans. Used to confirm "Captured" after the user
 *  presses Capture (the popup is closed by then so no other surface). */
function showDetachedToast(message: string, variant: 'success' | 'error'): void {
  const t = buildToast(message, variant);
  document.documentElement.appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; }, 2200);
  setTimeout(() => { t.remove(); }, 2700);
}

function buildToast(message: string, variant: 'success' | 'error'): HTMLDivElement {
  const t = document.createElement('div');
  const bg = variant === 'success' ? 'rgba(76, 175, 80, 0.95)' : 'rgba(229, 57, 53, 0.95)';
  Object.assign(t.style, {
    position: 'fixed',
    bottom: '24px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: bg,
    color: '#fff',
    padding: '10px 18px',
    borderRadius: '8px',
    fontFamily: '-apple-system, BlinkMacSystemFont, sans-serif',
    fontSize: '13px',
    fontWeight: '500',
    pointerEvents: 'none',
    zIndex: String(Z_TOP + 2),
    transition: 'opacity 0.4s ease-out',
    boxShadow: '0 4px 16px rgba(0, 0, 0, 0.18)',
  });
  t.textContent = message;
  return t;
}
