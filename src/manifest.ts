import { defineManifest } from '@crxjs/vite-plugin';
import pkg from '../package.json' with { type: 'json' };

export default defineManifest({
  manifest_version: 3,
  name: 'Magpie',
  version: pkg.version,
  description: pkg.description,
  minimum_chrome_version: '109',
  action: {
    default_popup: 'src/popup/popup.html',
    default_title: 'Magpie · 收藏到 GitHub 知识库',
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
});
