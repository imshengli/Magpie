# Privacy Policy / 隐私政策

> Last updated: 2026-05-10
> 最后更新：2026-05-10

---

## English

### TL;DR

**Magpie collects nothing.** All your data stays on your machine and your own GitHub repo. There is no telemetry, no analytics, no third-party tracking, no remote server operated by us.

### What Magpie does with your data

| Data | Where it lives | Why |
|---|---|---|
| Your GitHub Personal Access Token (PAT) | `chrome.storage.local` on your machine, sandboxed by Chrome | Authenticate API requests to GitHub on your behalf |
| Your repo settings (owner / repo / branch) | `chrome.storage.local` on your machine | Know where to commit |
| Captured article content (title, HTML, markdown, images) | Held briefly in extension memory while processing | Convert and upload |

### Where data is sent

Magpie only sends data to two destinations, both at **your explicit action** (clicking "Save to GitHub"):

1. **GitHub API** (`https://api.github.com`) — to commit your captured article + images into the repo **you configured**.
2. **The image URLs in the page you're capturing** — to download the images so they can be embedded in your knowledge base.

That's it. We do not operate any backend service. There is no analytics service, no error tracking, no usage statistics. Magpie does not phone home.

### On-device translation

The Chinese-to-English title translation feature uses **Chrome's built-in Translator API** (Gemini Nano). The translation runs entirely on your local machine. The text never leaves your computer.

### AI Boost (optional, opt-in)

Magpie has an optional **AI Boost** feature that lets you plug in your own LLM (OpenAI / Anthropic / DeepSeek / Ollama / any OpenAI-compatible endpoint) to auto-extract tags and (in upcoming versions) summaries, slugs, and markdown cleanup.

When AI Boost is enabled:

- **You provide your own API key.** Magpie does not bundle, share, or proxy any API key. The key is stored in `chrome.storage.local`, same as your GitHub PAT.
- **Requests go directly from your browser to the endpoint you configured.** Magpie has no backend; nothing is routed through us.
- **What is sent**: the article title and a truncated excerpt (≤ 2000 chars for tags) — never your API key to anyone other than the endpoint you configured.
- **You can disable it at any time** in the AI Boost tab; with the master switch off, no LLM calls are made.

### Image Hosting (optional, opt-in)

Magpie has an optional **Image Hosting** feature that uploads images to your own S3-compatible bucket (AWS S3 / Cloudflare R2 / Aliyun OSS / Tencent COS / MinIO etc.) instead of committing them into the article repo.

When Image Hosting is enabled:

- **You provide your own S3 access keys.** Magpie does not bundle, share, or proxy any credentials. They live in `chrome.storage.local`, same as your GitHub PAT.
- **Requests go directly from your browser to the S3 endpoint you configured.** AWS Signature V4 is computed client-side via Web Crypto API; nothing is routed through Magpie.
- **What is sent**: the image bytes themselves (already public — they came from a public webpage). No tokens, no other personal data.
- **Failed uploads silently fall back to the GitHub repo** so the article never fails to save.
- **You can disable it at any time** by switching back to "GitHub same repo" in the Image Hosting tab.

### Permissions explained

Magpie requests these Chrome permissions:

| Permission | Why |
|---|---|
| `<all_urls>` (host permission) | To extract content from any article page you visit, and to download images from any CDN |
| `storage` | To save your GitHub configuration locally |
| `scripting` | To inject the Readability content extractor into the active tab |
| `activeTab` | To access the current tab's content when you click the toolbar button |

### What we DO NOT do

- ❌ We do not collect any personal data.
- ❌ We do not track your browsing activity.
- ❌ We do not share data with any third party.
- ❌ We do not run any analytics or telemetry.
- ❌ We do not have access to your GitHub token (it stays on your machine).
- ❌ We do not store any data on remote servers.

### Open source

Magpie is fully open source under the MIT License at https://github.com/imshengli/Magpie. You can audit every line of code yourself.

### Removing your data

To delete all data Magpie stores: **uninstall the extension**. Chrome will remove all `chrome.storage.local` entries automatically. To clean up data already committed to your GitHub repo: that's your repo, manage it as you please.

### Contact

For privacy questions or concerns: **shengli0218@gmail.com** (preferred for sensitive matters) or post on the public feedback board at https://magpie.featurebase.app.

---

## 中文

### 一句话总结

**Magpie 啥都不收集。** 你的所有数据只存在你本机和你自己的 GitHub 仓库里。没有遥测，没有分析，没有第三方追踪，没有我们运行的远程服务器。

### Magpie 怎么处理你的数据

| 数据 | 存哪 | 为啥 |
|---|---|---|
| 你的 GitHub Personal Access Token (PAT) | 本机 `chrome.storage.local`，受 Chrome 沙盒保护 | 代你向 GitHub 发起 API 请求 |
| 你的仓库配置（owner / repo / branch） | 本机 `chrome.storage.local` | 知道往哪儿提交 |
| 抓取的文章内容（标题、HTML、markdown、图片） | 处理过程中**短暂**存在扩展内存里 | 转换 + 上传 |

### 数据传往哪里

Magpie 只在**你明确点击"保存到 GitHub"**后向两个目的地传数据：

1. **GitHub API** (`https://api.github.com`) — 把抓取的文章 + 图片提交到**你配置的**那个仓库
2. **抓取页面里的图片 URL** —— 下载图片以便嵌入到你的知识库

仅此而已。我们不运营任何后端服务，没有数据分析、没有错误追踪、没有使用统计。Magpie 不会"call home"。

### 端侧翻译

中文标题翻译为英文使用 **Chrome 内置的 Translator API**（Gemini Nano）。翻译完全在你本机进行，文本永远不离开你的电脑。

### AI 增强（可选，需手动开启）

Magpie 有一个可选的 **AI 增强**功能：你可以接入自己的大模型（OpenAI / Anthropic / DeepSeek / Ollama / 任何 OpenAI 兼容协议）来自动提取 tags（后续版本会陆续解锁摘要、slug 优化、markdown 整理）。

启用 AI 增强后：

- **你提供自己的 API Key。** Magpie 不打包、不分享、不代理任何 API Key。该 Key 存在 `chrome.storage.local`，与 GitHub PAT 同等待遇
- **请求直接从你的浏览器发往你配置的服务端点。** Magpie 没有任何后端，调用不经过我们
- **发送的内容**：文章标题 + 截断后的摘要（tags 任务 ≤ 2000 字）—— API Key 只发给你自己配置的那个 endpoint
- **任何时候都可以关闭**：在「AI 增强」栏目把总开关关掉，扩展就不会再发起任何 LLM 调用

### 图床（可选，需手动开启）

Magpie 有一个可选的 **图床**功能：你可以把图片传到自己的 S3 兼容 bucket（AWS S3 / Cloudflare R2 / 阿里云 OSS / 腾讯云 COS / MinIO 等），文章仓库只剩 markdown。

启用图床后：

- **你提供自己的 S3 Access Key + Secret Key。** Magpie 不打包、不分享、不代理任何凭证。Key 存在 `chrome.storage.local`，与 GitHub PAT 同等待遇
- **请求直接从你的浏览器 PUT 到你配置的 S3 endpoint。** AWS Signature V4 在浏览器内用 Web Crypto API 计算，不经过 Magpie
- **发送的内容**：图片 bytes 本身（这些图原本就是公开网页里的）。不发送 token，不发送其他个人信息
- **上传失败自动 fallback 到 GitHub 同仓库**，文章绝不会因为图床问题保存失败
- **任何时候都可以关闭**：在「图床」栏目把存储位置切回 GitHub 同仓库即可

### 权限说明

Magpie 申请的 Chrome 权限：

| 权限 | 用途 |
|---|---|
| `<all_urls>`（host 权限） | 从你访问的任意文章页提取正文，从任意 CDN 下载图片 |
| `storage` | 本地存你的 GitHub 配置 |
| `scripting` | 把 Readability 提取脚本注入到当前 tab |
| `activeTab` | 你点工具栏按钮时访问当前 tab 内容 |

### 我们**不做**的事

- ❌ 不收集任何个人数据
- ❌ 不追踪你的浏览行为
- ❌ 不向任何第三方分享数据
- ❌ 不跑任何分析 / 遥测
- ❌ 不接触你的 GitHub token（只存在你本机）
- ❌ 不在远程服务器存任何数据

### 开源

Magpie 在 MIT 协议下完全开源：https://github.com/imshengli/Magpie 。你可以自行审计每一行代码。

### 删除你的数据

要删除 Magpie 存的所有数据：**卸载扩展**即可。Chrome 会自动清除所有 `chrome.storage.local` 条目。已提交到 GitHub 仓库的数据 —— 那是你的仓库，你说了算。

### 联系方式

隐私相关问题：**shengli0218@gmail.com**（敏感事项推荐邮件），或在公开反馈板 https://magpie.featurebase.app 留言。
