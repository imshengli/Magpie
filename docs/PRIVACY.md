# Privacy Policy / 隐私政策

> Last updated: 2026-05-08
> 最后更新：2026-05-08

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

For privacy questions or concerns: **shengli0218@gmail.com** or open an issue at https://github.com/imshengli/Magpie/issues.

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

隐私相关问题：**shengli0218@gmail.com**，或在 https://github.com/imshengli/Magpie/issues 开 issue。
