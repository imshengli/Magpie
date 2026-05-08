import { defineConfig } from 'vite';
import { crx } from '@crxjs/vite-plugin';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from './src/manifest';

const here = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [crx({ manifest })],
  build: {
    target: 'esnext',
    sourcemap: true,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        // crxjs auto-discovers entries from manifest, but onboarding.html is
        // referenced via web_accessible_resources / chrome.tabs.create rather
        // than from manifest's main entries, so we add it explicitly to make
        // Vite process its <link> / <script> tags (otherwise CSS doesn't load).
        onboarding: resolve(here, 'src/onboarding/onboarding.html'),
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    hmr: { port: 5173 },
  },
});
