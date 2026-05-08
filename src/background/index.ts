import { captureActiveTab, saveLastCapture } from './pipeline';
import type { CaptureResponse, Request, SaveResponse } from '../lib/messaging/types';
import { describeError } from '../lib/util/error';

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
    captureActiveTab()
      .then((response) => sendResponse(response satisfies CaptureResponse))
      .catch((err: unknown) => {
        console.error('[Magpie] CAPTURE_TAB failed:', err);
        sendResponse({ ok: false, error: describeError(err) } satisfies CaptureResponse);
      });
    return true;
  }
  if (msg?.type === 'SAVE_TO_GITHUB') {
    saveLastCapture(msg.tags, msg.slugTitle)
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
