#!/usr/bin/env node
// Reconcile post statuses on Featurebase against scripts/featurebase-items.json.
// For each expected item, find the matching post (by title), compare statuses,
// and PATCH any drift.
//
// Usage:
//   FEATUREBASE_API_KEY=xxx node scripts/sync-featurebase.mjs            # dry run (default)
//   FEATUREBASE_API_KEY=xxx node scripts/sync-featurebase.mjs --commit   # apply PATCHes

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = resolve(__dirname, 'featurebase-items.json');

const API_BASE = 'https://do.featurebase.app';
const API_VERSION = '2026-01-01.nova';

const API_KEY = process.env.FEATUREBASE_API_KEY;
const COMMIT = process.argv.includes('--commit');

if (!API_KEY) {
  console.error('error: FEATUREBASE_API_KEY env var is required');
  process.exit(1);
}

async function fb(path, init = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Featurebase-Version': API_VERSION,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let json;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  if (!res.ok) {
    const msg = typeof json === 'string' ? json : JSON.stringify(json, null, 2);
    throw new Error(`${init.method ?? 'GET'} ${path} → HTTP ${res.status}: ${msg}`);
  }
  return json;
}

function unwrap(payload) {
  if (Array.isArray(payload)) return payload;
  for (const key of ['data', 'results', 'posts', 'statuses']) {
    if (payload && Array.isArray(payload[key])) return payload[key];
  }
  console.warn('  ⚠ unexpected response shape:');
  console.warn(JSON.stringify(payload, null, 2).slice(0, 500));
  return [];
}

// Pull all posts, paginating if needed. Featurebase paginates via `?page=N`
// or a cursor — we try a generic loop and stop when a page returns < limit.
async function fetchAllPosts() {
  const all = [];
  for (let page = 1; page <= 20; page++) {
    const r = unwrap(await fb(`/v2/posts?page=${page}&limit=50`));
    if (r.length === 0) break;
    all.push(...r);
    if (r.length < 50) break;
  }
  return all;
}

function postStatusName(post) {
  if (typeof post.status === 'string') return post.status;
  if (post.status && typeof post.status.name === 'string') return post.status.name;
  return '?';
}

async function main() {
  console.log(`Featurebase sync — ${COMMIT ? 'COMMIT mode' : 'DRY RUN (use --commit to apply)'}`);
  console.log('');

  console.log('→ GET /v2/post_statuses');
  const statuses = unwrap(await fb('/v2/post_statuses'));
  const statusByName = new Map(statuses.map((s) => [s.name.toLowerCase(), s]));
  console.log(`  ✓ ${statuses.length} statuses`);

  console.log('→ GET /v2/posts');
  const posts = await fetchAllPosts();
  console.log(`  ✓ ${posts.length} posts`);
  const postByTitle = new Map(posts.map((p) => [p.title, p]));
  console.log('');

  const { items } = JSON.parse(readFileSync(DATA_FILE, 'utf8'));

  const drift = [];
  const missing = [];
  for (const item of items) {
    const post = postByTitle.get(item.title);
    if (!post) {
      missing.push(item);
      continue;
    }
    const actual = postStatusName(post);
    if (actual.toLowerCase() === item.status.toLowerCase()) continue;
    drift.push({ post, expected: item.status, actual });
  }

  if (missing.length > 0) {
    console.log(`⚠ ${missing.length} item(s) in JSON not found on Featurebase:`);
    missing.forEach((m) => console.log(`    · ${m.title}`));
    console.log('  (re-run scripts/seed-featurebase.mjs --commit to create them)');
    console.log('');
  }

  if (drift.length === 0) {
    console.log('✓ All matched posts already have the expected status. Nothing to update.');
    return;
  }

  console.log(`Status drift (${drift.length}):`);
  drift.forEach((d, i) => {
    console.log(`  ${String(i + 1).padStart(2)}. ${d.post.title}`);
    console.log(`      actual:   ${d.actual}`);
    console.log(`      expected: ${d.expected}`);
  });
  console.log('');

  if (!COMMIT) {
    console.log('Dry run done. Re-run with --commit to apply PATCHes.');
    return;
  }

  console.log('Applying PATCHes...');
  let ok = 0;
  let fail = 0;
  for (const d of drift) {
    const target = statusByName.get(d.expected.toLowerCase());
    if (!target) {
      console.error(`  ✗ ${d.post.title} — expected status "${d.expected}" not found in account`);
      fail++;
      continue;
    }
    try {
      await fb(`/v2/posts/${d.post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ statusId: target.id }),
      });
      console.log(`  ✓ ${d.post.title}  →  ${d.expected}`);
      ok++;
    } catch (err) {
      console.error(`  ✗ ${d.post.title}`);
      console.error(`     ${err.message}`);
      fail++;
    }
  }
  console.log('');
  console.log(`Done. patched=${ok} failed=${fail}`);
}

main().catch((err) => {
  console.error('');
  console.error('FATAL:', err.message);
  process.exit(1);
});
