import { defineManifest } from '@crxjs/vite-plugin';
import pkg from '../package.json' with { type: 'json' };

export default defineManifest({
  manifest_version: 3,
  name: '__MSG_app_name__',
  version: pkg.version,
  description: '__MSG_app_desc__',
  default_locale: 'en',
  minimum_chrome_version: '109',
  icons: {
    16: 'icons/icon-16.png',
    48: 'icons/icon-48.png',
    128: 'icons/icon-128.png',
  },
  action: {
    default_popup: 'src/popup/popup.html',
    default_title: '__MSG_app_action_title__',
    default_icon: {
      16: 'icons/icon-16.png',
      48: 'icons/icon-48.png',
    },
  },
  options_page: 'src/options/options.html',
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/extract.ts'],
      run_at: 'document_idle',
    },
  ],
  permissions: ['storage', 'activeTab', 'scripting'],
  host_permissions: ['<all_urls>'],
  web_accessible_resources: [
    {
      resources: ['src/onboarding/onboarding.html'],
      matches: ['<all_urls>'],
    },
    {
      // Content scripts run in the page's web origin, not the extension
      // origin, so MV3 blocks chrome.runtime.getURL('_locales/...') fetches
      // unless the resource is explicitly exposed. Without this, the i18n
      // module silently falls back to the manifest's default_locale (en),
      // making the in-page selector toolbar always English even when the
      // user has chosen Chinese in Settings.
      resources: ['_locales/*/messages.json'],
      matches: ['<all_urls>'],
    },
  ],
});
