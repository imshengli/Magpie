#!/usr/bin/env node
// Seed Magpie's roadmap into Featurebase via the public REST API.
//
// Usage:
//   FEATUREBASE_API_KEY=xxx node scripts/seed-featurebase.mjs            # dry run (default)
//   FEATUREBASE_API_KEY=xxx node scripts/seed-featurebase.mjs --commit   # actually create
//
// Optional:
//   FEATUREBASE_BOARD="Feature Requests"   # board name (default: first board)
//
// Get your API key at https://auth.featurebase.app/login?redirect=/settings/api

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_FILE = resolve(__dirname, 'featurebase-items.json');

const API_BASE = 'https://do.featurebase.app';
const API_VERSION = '2026-01-01.nova';

const API_KEY = process.env.FEATUREBASE_API_KEY;
const BOARD_HINT = process.env.FEATUREBASE_BOARD; // optional name filter
const COMMIT = process.argv.includes('--commit');

if (!API_KEY) {
  console.error('error: FEATUREBASE_API_KEY env var is required');
  console.error('  → grab one from https://auth.featurebase.app/login?redirect=/settings/api');
  process.exit(1);
}

// ─── HTTP helper ───────────────────────────────────────────────────────────

async function fb(path, init = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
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

// Featurebase responses commonly use `{ data: ... }` or `{ results: ... }`
// or a bare array. Normalize.
function unwrap(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.data)) return payload.data;
  if (payload && Array.isArray(payload.results)) return payload.results;
  if (payload && Array.isArray(payload.boards)) return payload.boards;
  if (payload && Array.isArray(payload.statuses)) return payload.statuses;
  if (payload && Array.isArray(payload.posts)) return payload.posts;
  console.warn('  ⚠ unexpected response shape, dumping for debugging:');
  console.warn(JSON.stringify(payload, null, 2).slice(0, 500));
  return [];
}

// ─── Main ──────────────────────────────────────────────────────────────────

async function main() {
  console.log(`Featurebase seed — ${COMMIT ? 'COMMIT mode' : 'DRY RUN (use --commit to actually create)'}`);
  console.log('');

  // 1. List boards, pick the target.
  console.log('→ GET /v2/boards');
  const boards = unwrap(await fb('/v2/boards'));
  if (boards.length === 0) throw new Error('no boards found in your Featurebase account');
  const board = pickBoard(boards, BOARD_HINT);
  console.log(`  ✓ using board: ${board.name} (id=${board.id})`);
  console.log('');

  // 2. List post statuses, build name → id map.
  console.log('→ GET /v2/post_statuses');
  const statuses = unwrap(await fb('/v2/post_statuses'));
  console.log(`  ✓ found ${statuses.length} statuses: ${statuses.map((s) => s.name).join(', ')}`);
  const statusByName = new Map(statuses.map((s) => [s.name.toLowerCase(), s]));
  console.log('');

  // 3. Read items file.
  const raw = readFileSync(DATA_FILE, 'utf8');
  const { items } = JSON.parse(raw);
  console.log(`→ loaded ${items.length} items from ${DATA_FILE}`);

  // 4. Resolve each item's statusId; warn on mismatches.
  const resolved = items.map((item) => {
    const s = statusByName.get(item.status.toLowerCase());
    if (!s) {
      console.warn(`  ⚠ status "${item.status}" not found in your account — will fall back to first status`);
    }
    return {
      ...item,
      statusId: s?.id ?? statuses[0]?.id,
      statusResolved: s?.name ?? statuses[0]?.name ?? '?',
    };
  });
  console.log('');

  // 5. Dry-run preview.
  console.log('Items to create:');
  resolved.forEach((it, i) => {
    console.log(`  ${String(i + 1).padStart(2)}. [${it.statusResolved}] ${it.title}`);
  });
  console.log('');

  if (!COMMIT) {
    console.log('Dry run done. Re-run with --commit to actually create the posts.');
    return;
  }

  // 6. Real creates, sequential (so we don't trigger rate limits).
  console.log('Creating posts...');
  let ok = 0;
  let fail = 0;
  for (const it of resolved) {
    try {
      const body = {
        title: it.title,
        content: it.content,
        boardId: board.id,
        statusId: it.statusId,
      };
      const created = await fb('/v2/posts', { method: 'POST', body: JSON.stringify(body) });
      const id = created?.id ?? created?.data?.id ?? '?';
      console.log(`  ✓ [${it.statusResolved}] ${it.title}  (id=${id})`);
      ok++;
    } catch (err) {
      console.error(`  ✗ ${it.title}`);
      console.error(`     ${err.message}`);
      fail++;
    }
  }
  console.log('');
  console.log(`Done. created=${ok} failed=${fail}`);
}

// ─── helpers ───────────────────────────────────────────────────────────────

function pickBoard(boards, hint) {
  if (!hint) return boards[0];
  const lower = hint.toLowerCase();
  const match = boards.find((b) => (b.name ?? '').toLowerCase() === lower);
  if (match) return match;
  console.warn(`  ⚠ board "${hint}" not found, using first board: ${boards[0]?.name}`);
  return boards[0];
}

main().catch((err) => {
  console.error('');
  console.error('FATAL:', err.message);
  process.exit(1);
});
