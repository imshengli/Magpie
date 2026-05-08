#!/usr/bin/env node
// Generate Chrome extension icons (16/48/128) from a high-res source PNG.
// Source:  scripts/assets/magpie.source.png  (~1024x1024 from AI generator)
// Output:  public/icons/icon-{16,48,128}.png  (shipped in extension)
//
// Run:  npm run icons

import sharp from 'sharp';
import { dirname, join } from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, 'assets', 'magpie.source.png');
const outDir = join(here, '..', 'public', 'icons');

if (!existsSync(source)) {
  console.error(`✗ Source not found: ${source}`);
  console.error(`  Place a high-res square PNG at this path and re-run.`);
  process.exit(1);
}

const sizes = [16, 48, 128];

for (const size of sizes) {
  const out = join(outDir, `icon-${size}.png`);
  await sharp(source)
    .resize(size, size, {
      kernel: sharp.kernel.lanczos3,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(`✓ ${out.replace(here + '/..', '.')}`);
}

console.log(`\nGenerated ${sizes.length} icons.`);
