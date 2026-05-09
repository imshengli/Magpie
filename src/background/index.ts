import { captureActiveTab, enhanceLastCapture, saveLastCapture } from './pipeline';
import type {
  CaptureResponse,
  EnhanceLLMResponse,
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
  return false;
});

console.log('[Magpie] service worker booted');
