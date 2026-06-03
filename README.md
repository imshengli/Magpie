# Magpie

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Release](https://github.com/imshengli/Magpie/actions/workflows/release.yml/badge.svg)](https://github.com/imshengli/Magpie/actions/workflows/release.yml)
[![Privacy](https://img.shields.io/badge/privacy-zero%20telemetry-success)](./docs/user/PRIVACY.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

> **Like a magpie collecting shiny things — clip web articles into your own GitHub knowledge base.**

[**中文文档**](./README.zh-CN.md)

A Chrome extension that turns any web page into clean Markdown with localized images, and commits it to your GitHub repo — in one click.

---

## Why Magpie?

You found a great article and want to save it. The usual options all fall short:

| Approach | Problem |
|---|---|
| Pocket / Instapaper | Content lives on their servers; images are unreliable |
| Copy & paste | Rich text formatting breaks; images need manual saving |
| Bookmarks | Original page can change or disappear |
| Full-page screenshot | Not searchable, not copyable |

**Magpie's approach**: extract content → convert to Markdown → download images → commit to your own GitHub repo. Your knowledge, your repo, always plain text, always searchable, always portable.

---

## What You Get

Two capture modes produce a clean, structured output:

```
articles/                         ← Full articles
└── 2026-05-08-how-to-build-rag/
    ├── index.md
    └── images/
        ├── a3f4e9c1.png
        └── b7c2d180.jpg

clips/                            ← Drag-to-clip fragments (v0.8+)
└── 2026-05-12-sam-altman-on-gpt5/
    ├── index.md
    └── images/
        └── def01234.png
```

Each `index.md` includes full frontmatter:

```markdown
---
title: "How to Build a RAG System"
source_url: "https://example.com/posts/build-rag"
captured_at: 2026-05-08T10:30:00.000Z
author: "Jane Doe"
excerpt: "A practical guide to RAG architecture..."
tags: ["rag", "ai", "llm"]
---

# How to Build a RAG System
...
```

- Frontmatter compatible with Obsidian / Hugo / Jekyll out of the box
- Images named by SHA-256 hash with relative paths — automatic deduplication
- Slugs auto-translated from CJK titles to English (`如何构建 RAG` → `how-to-build-rag`)
- Tags extracted from page meta, editable before saving

---

## Features

### Capture

- **Full article** — Mozilla Readability extracts the main content into `articles/`
- **Drag-to-clip (v0.8+)** — draw a rectangle on the page to capture any DOM subtree (LCA algorithm) into `clips/`. Perfect for tweets, images, paragraphs, or code blocks. See [FRAGMENT_CAPTURE.md](./docs/user/FRAGMENT_CAPTURE.md)

### Conversion

- **Markdown** — Turndown + GFM (tables, strikethrough, task lists) + KaTeX math + custom code blocks
- **Image localization** — concurrent downloads (6 workers) in Service Worker, SHA-256 naming, automatic dedup
- **Content extraction** — 3-tier fallback: wait for load → Readability → `main`/`article`/`body` fallback

### GitHub Integration

- **Atomic commits** — Git Data API 4-step flow, all files in a single commit; auto `-2`/`-3` suffix on directory conflicts
- **Frontmatter metadata** — title / source_url / captured_at / author / excerpt / tags
- **Auto-tagging** — aggregates from OpenGraph, JSON-LD, `<meta keywords>`, and site mappings; editable chip UI
- **CJK → English slug** — Chrome built-in Translator API (Gemini Nano, local + free + private), pinyin fallback

### Optional Enhancements

- **AI enhance** — bring your own LLM API (OpenAI-compatible / Anthropic) for auto-tagging, summaries, slug optimization, and markdown cleanup. Each capability toggles independently; failures silently fall back. Zero backend, keys stored locally. See [AI_ENHANCEMENTS.md](./docs/user/AI_ENHANCEMENTS.md)
- **Image hosting** — upload images to your own S3-compatible storage (AWS / R2 / OSS / COS / MinIO), keeping your repo lean with markdown-only files. AWS Signature V4 signed in-browser, zero backend, auto-fallback to GitHub on failure. See [IMAGE_HOSTING.md](./docs/user/IMAGE_HOSTING.md)

### Privacy & UX

- **8-stage progress bar** with real-time feedback
- **Zero telemetry** — Magpie collects nothing. Tokens stay on your machine. Articles go only to your repo

---

## Install

> Currently available via GitHub Releases (Chrome Web Store listing is in progress).

1. Download the latest `magpie-v*.zip` from [Releases](https://github.com/imshengli/Magpie/releases)
2. Unzip (you'll get a `magpie/` directory)
3. Open Chrome → `chrome://extensions`
4. Enable **Developer mode** (top right)
5. Click **Load unpacked** → select the `magpie/` directory

The Magpie icon will appear in your toolbar.

---

## Quick Start

### 1. Create a GitHub repo

Create a new repo (public or private) as your knowledge base, e.g. `your-name/knowledge-base`.

### 2. Generate a Personal Access Token

1. Go to https://github.com/settings/personal-access-tokens/new
2. Choose **Fine-grained personal access token**
3. **Repository access** → "Only select repositories" → pick your repo
4. **Permissions** → "Repository permissions" → **Contents** → **Read and write**
5. Generate → copy the token (`github_pat_...`)

### 3. Configure Magpie

1. Click the extension icon → "Settings"
2. Enter **owner / repo / branch (default: main) / token**
3. Click **Test Connection** — should show a green checkmark
4. Save

### 4. Clip your first article

1. Open any article page
2. Click the Magpie icon → choose a capture mode:
   - **[Extract Article]** — full article via Readability
   - **[Select Content]** — enter drag-to-clip mode (v0.8+)
3. Edit tags (optional) → click "Save to GitHub"
4. A green commit link appears — your content is now in your repo

---

## Comparison

| Tool | Backend | Local images | Frontmatter | CJK slug | Zero telemetry | Open source |
|---|---|---|---|---|---|---|
| **Magpie** | **Your GitHub** | ✅ | ✅ | ✅ | ✅ | ✅ MIT |
| MarkDownload | Local download | ⚠️ | ⚠️ | ❌ | ✅ | ✅ |
| Obsidian Web Clipper | Obsidian Vault | ✅ | ✅ | ❌ | ✅ | ✅ |
| Notion Web Clipper | Notion servers | ❌ | ❌ | ❌ | ❌ | ❌ |
| Pocket | Mozilla servers | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## Privacy

Magpie collects **zero telemetry** and sends no data to any third party.

- Tokens and config stored in `chrome.storage.local`, sandboxed by Chrome
- Articles only sent to your own configured GitHub repo
- CJK translation uses Chrome's local Gemini Nano — text never leaves your machine
- No remote backend, no analytics, no error tracking

See [PRIVACY.md](./docs/user/PRIVACY.md) for full details.

---

## Documentation

Full index at [docs/README.md](./docs/README.md). Key pages:

| Document | Description |
|---|---|
| [ARCHITECTURE.md](./docs/dev/ARCHITECTURE.md) | System architecture, data flow, module responsibilities |
| [DEVELOPMENT.md](./docs/dev/DEVELOPMENT.md) | Local dev, build, test, debug, release |
| [ROADMAP.md](./docs/dev/ROADMAP.md) | Known issues and planned features |
| [FRAGMENT_CAPTURE.md](./docs/user/FRAGMENT_CAPTURE.md) | Drag-to-clip user guide (v0.8+) |
| [AI_ENHANCEMENTS.md](./docs/user/AI_ENHANCEMENTS.md) | AI features setup guide |
| [IMAGE_HOSTING.md](./docs/user/IMAGE_HOSTING.md) | S3/R2/OSS/COS image hosting guide |
| [PRIVACY.md](./docs/user/PRIVACY.md) | Privacy policy |
| [CHANGELOG.md](./CHANGELOG.md) | Version changelog |

---

## FAQ

**Q: Why isn't Magpie on the Chrome Web Store?**
A: It's in progress. See [PRODUCTIZATION.md](./docs/ops/PRODUCTIZATION.md). Use the unpacked install method for now.

**Q: Is my GitHub token safe?**
A: Yes. The token is stored only in `chrome.storage.local`, protected by Chrome's sandbox, and never sent to any server. Magpie is fully open source — you can audit every line. We recommend using a fine-grained PAT scoped to your target repo with Contents read/write only.

**Q: What if content extraction fails or looks wrong?**
A: Readability works for 99% of articles, but some SPAs with late-loading content may not extract well. Magpie has a 3-tier fallback. If a specific site consistently fails, please report the URL at [magpie.featurebase.app](https://magpie.featurebase.app).

**Q: What happens when image downloads fail?**
A: Failed images retain their remote URL (the main flow is not blocked). Common cause is CDN hotlink protection (403).

**Q: Can I save to multiple repos?**
A: Currently single-repo only. Multi-repo support is on the roadmap.

**Q: Not happy with the Markdown output?**
A: You can **copy the full text** from the popup preview panel and paste it into any editor. Or clone the repo and customize the Turndown rules (see ARCHITECTURE.md).

---

## Acknowledgements

Magpie is built on these open source projects:

- [Mozilla Readability](https://github.com/mozilla/readability) — content extraction (same engine as Firefox Reader Mode)
- [Turndown](https://github.com/mixmark-io/turndown) — HTML → Markdown conversion
- [linkedom](https://github.com/WebReflection/linkedom) — DOM emulation in Service Worker
- [pinyin-pro](https://github.com/zh-lx/pinyin-pro) — Chinese to pinyin fallback
- [@crxjs/vite-plugin](https://github.com/crxjs/chrome-extension-tools) — MV3 + Vite bundling
- Chrome built-in Translator API (Gemini Nano)

---

## Contributing

PRs, issues, and ideas are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) first.
By participating, you agree to the [Code of Conduct](./CODE_OF_CONDUCT.md).

---

## License

[MIT](./LICENSE) © 2026 imshengli
