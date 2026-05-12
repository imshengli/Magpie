import {
  captureActiveTab,
  enhanceLastCapture,
  enhanceLastFragment,
  getLastFragment,
  saveLastCapture,
  saveLastFragment,
  startFragmentCapture,
} from './pipeline';
import type {
  CaptureResponse,
  EnhanceLLMFragmentResponse,
  EnhanceLLMResponse,
  FragmentCaptureResponse,
  FragmentLastResponse,
  Request,
  SaveResponse,
} from '../lib/messaging/types';
import { describeError } from '../lib/util/error';
import { initI18n } from '../lib/i18n';

// Kick off i18n load on SW boot. Handlers below await this so that any error
// message returned via t() uses the user's chosen language.
const i18nReady = initI18n();

chrome.runtime.onInstalled.addListener((details) => {
  console.log('[Magpie] installed', details.reason);
  if (details.reason === 'install') {
    void chrome.tabs.create({
      url: chrome.runtime.getURL('src/onboarding/onboarding.html'),
    });
  }
});

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse) => {
  if (msg?.type === 'CAPTURE_TAB') {
    i18nReady
      .then(() => captureActiveTab())
      .then((response) => sendResponse(response satisfies CaptureResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] CAPTURE_TAB failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies CaptureResponse);
      });
    return true;
  }
  if (msg?.type === 'ENHANCE_LLM') {
    i18nReady
      .then(() => enhanceLastCapture())
      .then((response) => sendResponse(response satisfies EnhanceLLMResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] ENHANCE_LLM failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies EnhanceLLMResponse);
      });
    return true;
  }
  if (msg?.type === 'SAVE_TO_GITHUB') {
    i18nReady
      .then(() => saveLastCapture(msg.tags, msg.slugTitle))
      .then((response) => sendResponse(response satisfies SaveResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] SAVE_TO_GITHUB failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies SaveResponse);
      });
    return true;
  }
  if (msg?.type === 'START_FRAGMENT_MODE') {
    i18nReady
      .then(() => startFragmentCapture())
      .then((response) => {
        sendResponse(response satisfies FragmentCaptureResponse);
        // Try to auto-open the popup so the user immediately sees the
        // captured fragment and can review/save. Chrome 127+ allows this
        // when the call descends from a user-initiated message; older
        // versions reject silently and fall back to the in-page toast.
        if (response.ok) tryOpenPopup();
      })
      .catch((err: unknown) => {
        console.error('[Magpie] START_FRAGMENT_MODE failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies FragmentCaptureResponse);
      });
    return true;
  }
  if (msg?.type === 'GET_LAST_FRAGMENT') {
    sendResponse({ ok: true, data: getLastFragment() } satisfies FragmentLastResponse);
    return false;
  }
  if (msg?.type === 'ENHANCE_LLM_FRAGMENT') {
    i18nReady
      .then(() => enhanceLastFragment())
      .then((response) => sendResponse(response satisfies EnhanceLLMFragmentResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] ENHANCE_LLM_FRAGMENT failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies EnhanceLLMFragmentResponse);
      });
    return true;
  }
  if (msg?.type === 'SAVE_FRAGMENT_TO_GITHUB') {
    i18nReady
      .then(() => saveLastFragment(msg.tags, msg.slugTitle))
      .then((response) => sendResponse(response satisfies SaveResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] SAVE_FRAGMENT_TO_GITHUB failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies SaveResponse);
      });
    return true;
  }
  return false;
});


function tryOpenPopup(): void {
  if (!chrome.action?.openPopup) return;
  void chrome.action.openPopup().catch((err: unknown) => {
    // Older Chromes / no user-gesture context — silent fallback to the
    // in-page toast that already tells the user to click the icon.
    console.warn('[Magpie] auto-openPopup not allowed:', err);
  });
}

console.log('[Magpie] service worker booted');
