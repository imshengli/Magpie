# Magpie

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Release](https://github.com/imshengli/Magpie/actions/workflows/release.yml/badge.svg)](https://github.com/imshengli/Magpie/actions/workflows/release.yml)
[![Privacy](https://img.shields.io/badge/privacy-zero%20telemetry-success)](./docs/user/PRIVACY.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

> **像喜鹊一样，把网上闪光的好东西叼回你的 GitHub 知识库。**

一个 Chrome 扩展，**点一下**就把当前网页文章变成干净的 Markdown，原图本地化，一键提交到你自己的 GitHub 仓库。

---

## 为什么写这个

读到一篇好文章想存下来，常见做法：
- ❌ **Pocket / Instapaper** —— 文章离开他们的服务器就没了，富图不可控
- ❌ **手动复制粘贴** —— 富文本格式炸裂，图片要一张一张存
- ❌ **浏览器书签** —— 原网页关了 / 改了就找不到
- ❌ **截全屏 PNG** —— 没法搜索、没法复制段落

**Magpie 的方案**：抓正文 → 转 Markdown → 下载图片 → 提交到你自己的 GitHub 仓库。**你的知识，你的服务器（其实是 GitHub），永远是文本，永远可搜索，永远可移植。**

---

## 你拿到的是什么

**两种捕获模式**：

```
articles/                         ← 整篇文章
└── 2026-05-08-how-to-build-rag/
    ├── index.md
    └── images/
        ├── a3f4e9c1.png
        ├── b7c2d180.jpg
        └── e2c1f5a3.webp

clips/                            ← 拖拽选取的片段（v0.8+）
└── 2026-05-12-sam-altman-on-gpt5/
    ├── index.md                  ← 单条 tweet / 一段引用 / 一张图 / 一个代码块
    └── images/
        └── def01234.png
```

`index.md` 长这样：

```markdown
---
title: "如何构建 RAG 系统"
source_url: "https://example.com/posts/build-rag"
captured_at: 2026-05-08T10:30:00.000Z
author: "张三"
excerpt: "本文介绍 RAG 的核心思路..."
tags: ["rag", "ai", "llm", "掘金"]
---

# 如何构建 RAG 系统

RAG（Retrieval-Augmented Generation）是...

![架构图](images/a3f4e9c1.png)

## 1. 文档切片
...
```

**特点**：
- ✅ frontmatter 元数据齐全，Obsidian / Hugo / Jekyll 直接用
- ✅ 图片用 SHA-256 哈希命名 + 相对路径，自动去重
- ✅ slug 自动从中文标题翻译为英文（`如何构建 RAG` → `how-to-build-rag`）
- ✅ 标签自动从页面 meta 提取，可手动编辑

---

## 功能

- **两种捕获模式**：
  - **整篇文章**：Mozilla Readability 提取正文，落到 `articles/`
  - **拖拽选取（v0.8+）**：在页面上画矩形 → 自动识别 DOM 子树（LCA 算法）→ 落到 `clips/`。适合单条 tweet、单张图片、长文段落、代码块。详见 [FRAGMENT_CAPTURE.md](./docs/user/FRAGMENT_CAPTURE.md)
- **正文提取**：基于 Mozilla Readability，三层兜底（等加载完成 → Readability → main/article/body 兜底）
- **Markdown 转换**：turndown + GFM（表格 / 删除线 / 任务列表）+ KaTeX 数学公式 + 自定义代码块
- **图片本地化**：SW 内并发下载（concurrency=6），SHA-256 命名，DOM 重写 src 为相对路径，同 hash 自动 dedup
- **GitHub 原子提交**：Git Data API 四步流程，所有文件一次性进同 commit；目录冲突自动 -2/-3 后缀
- **frontmatter 元数据**：title / source_url / captured_at / author / excerpt / tags
- **标签自动建议**：从 OpenGraph / JSON-LD / `<meta keywords>` / 站点映射多源汇总，chip UI 可编辑
- **中文标题翻译为英文 slug**：Chrome 内置 Translator API（Gemini Nano，本地 + 免费 + 私密），不可用时 fallback 到 pinyin
- **AI 增强（可选）**：配置自己的大模型 API（OpenAI 兼容 / Anthropic），让 LLM 自动提取 tags、生成摘要、优化 slug、整理 markdown 格式。每个能力独立开关，调用失败静默 fallback。零后端，key 只存你本机
- **图床支持（可选）**：把图片传到自己的 S3 兼容存储（AWS / R2 / OSS / COS / MinIO 等），文章仓库只剩 markdown 大幅缩小体积。AWS Signature V4 浏览器内签名，零后端，上传失败自动 fallback 到 GitHub
- **进度反馈**：8 阶段实时进度条
- **零遥测**：Magpie 不收集任何数据，token 只存你本机，文章只传你自己的仓库

---

## 安装

> 🚧 暂未上架 Chrome Web Store。当前从 GitHub Releases 手动安装。

1. 去 [Releases 页面](https://github.com/imshengli/Magpie/releases) 下载最新的 `magpie-v*.zip`
2. 解压（得到一个 `magpie/` 目录）
3. 打开 Chrome → `chrome://extensions`
4. 右上角开启**开发者模式**
5. 点**加载已解压的扩展程序** → 选解压出的 `magpie/` 目录

工具栏会出现 图标。

---

## 使用

### 第 1 步：在 GitHub 准备一个仓库

新建一个仓库（公开/私有都行）作为你的知识库，例如 `your-name/knowledge-base`。

### 第 2 步：创建 Personal Access Token

1. 访问 https://github.com/settings/personal-access-tokens/new
2. 选 **Fine-grained personal access token**
3. **Repository access** → "Only select repositories" → 选你刚建的仓库
4. **Permissions** → "Repository permissions" 找 **Contents** → 选 **Read and write**
5. 生成 → 复制 token（`github_pat_...`）

### 第 3 步：配置 Magpie

1. 点扩展图标 → 右下角"设置 →"
2. 填入 **owner / repo / branch（默认 main）/ token**
3. 点**测试连接** → 应该显示绿色"✓ 连接成功"
4. 保存

### 第 4 步：抓第一篇文章

1. 打开任意文章页面
2. 点 图标 → 选择捕获方式：
   - **[开始提取]** —— 抓整篇文章（Readability）
   - **[选取内容]** —— 进入拖框模式，画矩形选取页面任意一块（v0.8+）
3. 编辑标签（可选）→ 点"保存到 GitHub"
4. 几秒后弹出绿色 commit 链接，内容已经在你的仓库里了

---

## 与同类工具对比

| 工具 | 后端 | 离线本地化图片 | 自定义 frontmatter | 中→英 slug 翻译 | 零遥测 | 开源 |
|---|---|---|---|---|---|---|
| **Magpie** | **你自己的 GitHub** | ✅ | ✅ | ✅ | ✅ | ✅ MIT |
| MarkDownload | 本地下载 | 部分 | 部分 | ❌ | ✅ | ✅ |
| Obsidian Web Clipper | Obsidian Vault | ✅ | ✅ | ❌ | ✅ | ✅ |
| Notion Web Clipper | Notion 服务器 | ❌ | ❌ | ❌ | ❌ | ❌ |
| Pocket | Mozilla 服务器 | ❌ | ❌ | ❌ | ❌ | ❌ |

---

## 隐私

Magpie **不收集任何遥测**、不向任何第三方传数据。

- Token 和配置只存你本机的 `chrome.storage.local`
- 文章只传到你自己配置的 GitHub 仓库
- 中文翻译用 Chrome 本地 Gemini Nano，文本不离开你的电脑
- 无远程后端、无分析、无错误追踪

详见 [PRIVACY.md](./docs/user/PRIVACY.md)（中英双语）。

---

## 文档

完整索引见 [docs/README.md](./docs/README.md)。常用入口：

| 文件 | 用途 |
|---|---|
| [docs/dev/ARCHITECTURE.md](./docs/dev/ARCHITECTURE.md) | 系统架构、数据流、模块职责、关键决策 |
| [docs/dev/DEVELOPMENT.md](./docs/dev/DEVELOPMENT.md) | 本地开发、构建、测试、调试、发版 |
| [docs/dev/ROADMAP.md](./docs/dev/ROADMAP.md) | 已知技术问题、未来功能扩展点 |
| [docs/user/FRAGMENT_CAPTURE.md](./docs/user/FRAGMENT_CAPTURE.md) | 拖拽选取使用指南（v0.8+） |
| [docs/user/AI_ENHANCEMENTS.md](./docs/user/AI_ENHANCEMENTS.md) | AI 增强使用指南（配 LLM API） |
| [docs/user/IMAGE_HOSTING.md](./docs/user/IMAGE_HOSTING.md) | 图床使用指南（配 S3/R2/OSS/COS） |
| [docs/user/PRIVACY.md](./docs/user/PRIVACY.md) | 隐私政策（中英双语） |
| [docs/history/HISTORY.md](./docs/history/HISTORY.md) | 9 个 MVP 阶段 + v0.2-v0.6 演进日志 |
| [docs/history/JOURNAL.md](./docs/history/JOURNAL.md) | 项目纪事（叙事 + 决策 + 协作模式） |
| [docs/ops/PRODUCTIZATION.md](./docs/ops/PRODUCTIZATION.md) | 产品化路线图（上架 / 截图 / 等） |
| [CHANGELOG.md](./CHANGELOG.md) | 版本变更日志 |

---

## FAQ

**Q: 为什么没上架 Chrome Web Store？**
A: 在做了，详见 [PRODUCTIZATION.md](./docs/ops/PRODUCTIZATION.md) 里 #11。在那之前先用 unpacked 安装。

**Q: 我的 GitHub Token 安全吗？**
A: 安全。Token 只存你本机的 `chrome.storage.local`，受 Chrome 沙盒保护，不上传到任何服务器。Magpie 完全开源，可自审。建议用 fine-grained PAT 仅授权目标仓库 + Contents 写权限。

**Q: 抓不到正文 / 抓得乱怎么办？**
A: Readability 对 99% 文章都管用，但有些 SPA 加载晚的页面可能不行。Magpie 内置三层兜底（等加载完成 → Readability → 全文文本兜底）。如果某站点频繁出问题，请到 [magpie.featurebase.app](https://magpie.featurebase.app) 提反馈附上 URL，我加针对性修复。

**Q: 图片下载失败？**
A: 失败的图片会保留远程 URL（不阻塞主流程），markdown 仍能渲染。常见原因是 CDN 防盗链（403），未来会通过 declarativeNetRequest 自动加 Referer 解决。

**Q: 我可以选保存到不同的仓库吗？**
A: 当前只支持单仓库（默认配置）。多仓库支持在 ROADMAP 里规划，欢迎催。

**Q: Markdown 格式不满意？**
A: 在 popup 预览面板可以**复制全文**到剪贴板，粘贴到任意编辑器二次加工。或者克隆仓库自定义 turndown 规则（见 ARCHITECTURE.md）。

---

## 贡献

欢迎 PR / Issue / 想法！请先看 [CONTRIBUTING.md](./CONTRIBUTING.md)。
参与本项目即表示你接受 [行为准则](./CODE_OF_CONDUCT.md)。

---

## 致谢

Magpie 站在以下开源巨人的肩膀上：

- [Mozilla Readability](https://github.com/mozilla/readability) — Firefox Reader Mode 同款正文提取
- [Turndown](https://github.com/mixmark-io/turndown) — HTML → Markdown 转换
- [linkedom](https://github.com/WebReflection/linkedom) — Service Worker 内的 DOM 模拟
- [pinyin-pro](https://github.com/zh-lx/pinyin-pro) — 中文转拼音兜底
- [@crxjs/vite-plugin](https://github.com/crxjs/chrome-extension-tools) — MV3 + Vite 打包
- Chrome 内置 Translator API（Gemini Nano）

---

## 技术栈

TypeScript + Vite + `@crxjs/vite-plugin` ／ `@mozilla/readability` ／ `turndown` + `linkedom` ／ `pinyin-pro` ／ Chrome 内置 Translator API

---

## License

[MIT](./LICENSE) © 2026 imshengli
