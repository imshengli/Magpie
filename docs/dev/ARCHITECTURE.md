# 架构

## 1. 系统定位

**Magpie** 是一个 Chrome MV3 扩展，把任意网页的正文一键转成 Markdown 并提交到用户配置的 GitHub 知识库仓库，包含原图下载、frontmatter 元数据、标签自动建议、中文标题翻译，以及可选的 AI 增强（自定义 LLM 自动提取 tags / 生成摘要 / 优化 slug / 整理 markdown）。v0.8 起支持**两种捕获模式**：整篇文章（Readability）落到 `articles/`，拖拽选取的片段落到 `clips/`。

> 名字寓意：喜鹊 (magpie) 以"收集亮闪闪的东西"闻名 — 我们也在网海里收集发亮的好文章，叼回自己的小窝。

**目标用户**：习惯用 GitHub 仓库 / Obsidian / 静态博客作为长期知识沉淀的人。

---

## 2. 整体数据流

```
┌──────────────┐   click   ┌──────────────────────────────────┐
│ Page (tab)   │ ◀──────── │  Popup UI (wizard)                │
│ content.ts   │           │  (window context, has Translator) │
└──────┬───────┘           └────────────┬─────────────────────┘
       │ EXTRACT                        │ CAPTURE_TAB / ENHANCE_LLM /
       │ Readability + 图片URL + tags   │ SAVE_TO_GITHUB { tags, slugTitle }
       ▼                                ▼
┌──────────────────────────────────────────────────────┐
│  Service Worker                                       │
│  ┌─────────────────────────────────────────────────┐ │
│  │  background/pipeline.ts                          │ │
│  │                                                  │ │
│  │  CAPTURE:  extract → fetch images                │ │
│  │            → upload to S3? (if hosting enabled) │ │
│  │            → katex → rewrite img src → turndown │ │
│  │            → cache { article, images } in mem   │ │
│  │                                                  │ │
│  │  ENHANCE:  Promise.all(                          │ │
│  │              formatMarkdown? summary?            │ │
│  │              tags? slug?  )                      │ │
│  │            → write LLM output back to lastCapture│ │
│  │                                                  │ │
│  │  SAVE:     rebuild frontmatter w/ user tags     │ │
│  │            → resolve folder collision           │ │
│  │            → blob×N → tree → commit → ref       │ │
│  └─────────────────────────────────────────────────┘ │
│        │                                              │
│        │ broadcast PROGRESS events                    │
└────────┼──────────────────────────────────────────────┘
         │                          │                   │ HTTPS
         ▼                          ▼                   ▼
   Popup updates             User-configured       GitHub repo
   progress bar              LLM endpoint          articles/2026-MM-DD-{slug}/
                             (OpenAI / Anthropic)    index.md
                                                     images/{sha8}.{ext}
```

**关键点**：
- 提取在 content script（需要 DOM）
- 转换 / 下载图片 / 上传 GitHub 在 SW（独立长期任务）
- 翻译在 popup（Chrome Translator API 在 window 上下文最稳定）
- popup ↔ SW 通过 `chrome.runtime.sendMessage` 双向通讯，PROGRESS 事件用广播

---

## 3. 目录与模块

```
magpie/
├── src/
│   ├── manifest.ts             # MV3 manifest（TS 化，crxjs 读取）
│   ├── background/
│   │   ├── index.ts            # SW 入口 + onMessage 路由
│   │   └── pipeline.ts         # 提取→转换→图片→上传 总编排
│   ├── content/
│   │   ├── extract.ts          # 注入页面：Readability + 三层兜底 + 选取模式入口
│   │   ├── selector-ui.ts      # 拖拽选取浮层 + 聚光灯 + 确认工具栏（v0.8+）
│   │   └── fragment-extract.ts # 矩形 → DOM 子树（LCA 算法）（v0.8+）
│   ├── popup/
│   │   ├── popup.html|css|ts   # 工具栏弹窗 UI
│   ├── options/
│   │   ├── options.html|css|ts # 设置页 + 测试连接
│   ├── lib/
│   │   ├── convert/            # HTML → Markdown
│   │   │   ├── turndown.ts     # turndown + linkedom（精选 GFM）
│   │   │   ├── table-rule.ts   # 自定义表格规则（绕开 linkedom 不支持 .rows）
│   │   │   ├── katex.ts        # 数学公式预处理
│   │   │   └── frontmatter.ts  # YAML 序列化
│   │   ├── extract/            # 页面信息提取
│   │   │   ├── image-urls.ts   # srcset / data-src / 相对路径解析
│   │   │   └── tags.ts         # 标签建议（meta + JSON-LD + 站点映射）
│   │   ├── github/             # GitHub REST 客户端
│   │   │   ├── client.ts       # GitHubClient + 错误友好化
│   │   │   ├── git-data.ts     # blob/tree/commit/ref 四步原子提交
│   │   │   ├── conflict.ts     # 文件夹冲突自动 -2/-3
│   │   │   ├── test-connection.ts
│   │   │   └── types.ts
│   │   ├── images/
│   │   │   ├── fetch.ts        # 并发下载 + 超时
│   │   │   ├── hash.ts         # SHA-256 + Content-Type → ext
│   │   │   ├── rewrite.ts      # DOM 改 <img src> 为本地路径或图床 URL
│   │   │   ├── sign-s3.ts      # AWS Signature V4 (Web Crypto API)
│   │   │   └── upload-s3.ts    # PUT 到 S3 兼容 bucket + 测试连接
│   │   ├── llm/                # AI Boost — 可选 LLM 增强（v0.6+）
│   │   │   ├── types.ts        # LLMClient / LLMRequest / EnhanceResult
│   │   │   ├── client.ts       # createClient(settings.llm) 工厂
│   │   │   ├── client-openai.ts    # OpenAI 兼容 chat/completions
│   │   │   ├── client-anthropic.ts # Anthropic Messages API
│   │   │   ├── prompts.ts      # 4 个任务的中英 prompt + sanitizers
│   │   │   ├── parsers.ts      # parseTagsResponse 等输出解析
│   │   │   └── enhance.ts      # enhanceTags / Summary / Slug / FormatMarkdown
│   │   ├── messaging/types.ts  # 跨上下文消息类型集中地
│   │   ├── slug/
│   │   │   ├── pinyin.ts       # pinyin-pro 包装
│   │   │   ├── translate.ts    # Chrome Translator API（中→英）
│   │   │   └── sanitize.ts     # slugify + buildArticlePath
│   │   ├── storage/settings.ts # chrome.storage.local 读写 + onChanged
│   │   └── util/
│   │       ├── base64.ts       # ArrayBuffer → base64（chunked）
│   │       ├── concurrency.ts  # 自写 pLimit
│   │       ├── error.ts        # describeError(err) 含 stack
│   │       └── url.ts          # isInjectableUrl 共享：bg + popup 单一来源
│   └── types/
│       ├── settings.ts
│       └── turndown-plugin-gfm.d.ts
├── tests/unit/                 # 8 个测试文件，149 个用例
├── docs/                       # 本文档体系
├── package.json / tsconfig.json / vite.config.ts
└── README.md
```

**约束**：
- 文件 ≤ 200 行
- 函数 ≤ 20 行
- `noUncheckedIndexedAccess` + `verbatimModuleSyntax` + strict

---

## 4. 关键设计决策

### 4.1 三个执行上下文的分工

| 上下文 | 跑什么 | 为什么 |
|---|---|---|
| **content script** | Readability、图片 URL 收集、标签建议 | 需要 `document` / `DOMParser` / `Readability` 依赖完整 DOM |
| **service worker** | turndown、图片 fetch、GitHub API、KaTeX 预处理 | 需要长期 fetch 能力 + 与页面解耦的 origin（绕 CORS） |
| **popup** | UI、Translator API、tag 编辑、进度展示 | window 上下文 Translator 最稳；UI 必须在 popup |

### 4.2 SW 内跑 Turndown 的方法

Turndown 内部要 DOM。SW 没 DOM。

**用 `linkedom` 做 DOM 垫片**：
```ts
import { parseHTML } from 'linkedom';
const { document } = parseHTML(`<!DOCTYPE html><html><body>${html}</body></html>`);
service.turndown(document.body as unknown as HTMLElement);
```

不用 `jsdom`（有 native 依赖、太大），不用 `happy-dom`（API 兼容性次于 linkedom）。

**代价**：linkedom 不实现 `HTMLTableElement.rows` 等少数 getter，所以 GFM 自带 tables 规则会崩。我们自写 `table-rule.ts` 绕开。

### 4.3 GitHub 写入用 Git Data API（不是 Contents API）

Contents API 一次只能 PUT 一个文件，N 个文件 = N 个 commit，污染历史。

Git Data API 四步流程实现**多文件原子提交**：
```
GET   /git/ref/heads/{branch}      → baseCommitSha
GET   /git/commits/{sha}           → baseTreeSha
POST  /git/blobs (×N 并行)         → blobShas
POST  /git/trees   (with base_tree) → newTreeSha    ← base_tree 关键
POST  /git/commits                 → newCommitSha
PATCH /git/refs/heads/{branch}     → fast-forward
```

`base_tree` 让 GitHub 在原 tree 基础上增量打补丁，**否则会清空仓库其它文件**。这是新人最容易踩的坑。

### 4.4 图片下载 + 命名

- **fetch 在 SW**（扩展 origin 默认绕 CORS）+ `credentials: 'omit'`（不带 cookie）
- 并发 6，单图 15s 超时
- 失败保留远程 URL，**不阻塞主流程**
- SHA-256 截 8 hex 命名（碰撞率约 0.05% / 2000 张），**同篇内冲突自动延长 8→10→12**

为何 8 而不是 6 hex：
- 6 hex (24 bit) 在 2000 张时碰撞率 12% — 不可接受（生日悖论）
- 8 hex (32 bit) 在 2000 张时碰撞率 0.05% — 安全
- 同 hash 即同图，自动 dedup 到一个文件

### 4.5 URL 重写：DOM 改 src，不是正则改 markdown

先 parse content HTML → 改 `<img src>` → 再交给 turndown。

不在最终 markdown 上正则替换，因为：
- 嵌套描述文本里的 `]` `(` 会让正则误伤
- 图片 alt 里的换行也容易出错
- DOM 操作更安全、更可读

### 6. 中文标题翻译（v0.3）

- Chrome 138+ 内置 Translator API（Gemini Nano，本地、免费、无 API key）
- 在 **popup** 调用（SW 上下文支持不一致）
- 三层兜底：
  1. Translator 可用 → 英文 slug
  2. API 不可用或失败 → pinyin
  3. 标题非中文 → 直接 slugify
- frontmatter `title:` 始终保留**原文**，只是 slug 用英文

### 4.7 AI Boost 架构（v0.6+）

可选的 LLM 增强层，**完全 opt-in**，不影响核心 capture/save 流程。

**模块边界**：
- `src/lib/llm/` 只关心"调用 LLM 拿结果"，不知道 pipeline 怎么跑
- `background/pipeline.ts: enhanceLastCapture()` 是高层编排：按 features 收集任务，`Promise.all` 并发跑，把结果写回 `lastCapture.article`
- 弹一个独立的 `ENHANCE_LLM` 消息触发，不混在 capture / save 内

**双 provider 抽象**：
```ts
interface LLMClient {
  complete(req: LLMRequest): Promise<string>;
  ping(): Promise<PingResult>;
}
```
两个实现（`OpenAIClient` / `AnthropicClient`）共享 transport 层（`fetchWithTimeout` + 错误分类）。Anthropic 浏览器直连必须带 `anthropic-dangerous-direct-browser-access: true` header。

**并发策略**：
- 4 个任务（formatMd / summary / tags / slug）通过 `Promise.all` 真·并发
- 关键约束：所有任务**只读不可变输入**（原 markdown / article），不能依赖另一个任务的输出
- 取舍：slug 不再读 LLM summary 而是 article.excerpt（Readability），tags 不再读 LLM 整理后的 markdown 而是原始 markdown — 质量微降，延迟从 sum(N) → max(N)

**fallback 三大铁律**：
1. LLM 调用从不抛异常出 capture/save（`classifyEnhanceError` 把 throw 转 `{ ok: false, reason }`）
2. 任何字段 LLM 失败 → 用原始非 LLM 路径（meta tags / Readability excerpt / pinyin / raw markdown）
3. formatMarkdown 输出长度 < 80% 输入视为 LLM 砍内容，丢弃 LLM 结果用原 markdown；输入超 8000 字时把 tail 直接拼回去保零损失

**隐私边界**：API key 与 GitHub PAT 同等待遇（chrome.storage.local），请求直达用户配置的 endpoint，扩展自身无后端无遥测。

### 4.8 图床 (Image Hosting) 架构（v0.7+）

可选的图床层，**完全 opt-in**，不影响核心 capture/save 流程。把图片从 GitHub 仓库外移，文章 repo 体积大幅缩小。

**模块边界**：
- `src/lib/images/sign-s3.ts` 纯函数：AWS Signature V4 算法（Web Crypto API 实现 HMAC-SHA256），约 200 行，可复用于任何 S3 兼容服务
- `src/lib/images/upload-s3.ts` 高层 API：PUT 包装 + 错误分类 + URL 拼接 + 测试上传
- `pipeline.ts: uploadImagesToHosting()` 编排：在 `fetchAllImages` 之后并发上传到 S3（`Promise.all` + pLimit 4），结果写回 `FetchedImage.hostingUrl`
- `buildUrlMap()` 优先 hostingUrl 否则 relativePath；`buildFiles()` 过滤掉已 hosting 的图，只 commit 落地的图

**协议覆盖**：
- AWS S3 / Cloudflare R2 / 阿里云 OSS / 腾讯云 COS / MinIO / Backblaze B2 / Wasabi
- **始终 path-style URL**：`<endpoint>/<bucket>/<pathPrefix><key>`。virtual-hosted style 需要 per-provider 检测，复杂度收益不成正比
- 用户填 6 个字段：endpoint / region / bucket / accessKeyId / secretAccessKey / (可选 pathPrefix + publicUrlBase)

**签名策略**：
- 浏览器端做 V4 签名，Access Key 与 GitHub PAT 同等待遇放 `chrome.storage.local`
- 不引入 aws4fetch / aws-sdk 等第三方库（200 行 V4 vs 大型 SDK 维护负担）
- known-answer test：用 AWS 官方文档样本验证签名正确（`tests/unit/sign-s3.test.ts`）

**fallback 铁律**：
1. 任一图上传失败 → `console.warn` + 该图回退到 GitHub 同仓库路径（写到 `buildFiles` 的 commit 列表）
2. 所有图都失败 → 退化到旧的"全部 in-repo"行为，等价于关闭图床
3. 上传失败**绝不抛异常**出 `processArticle`，capture / save 流程不受任何影响

**CORS 障碍**：
浏览器扩展 PUT 到 S3 endpoint 触发 OPTIONS 预检。所有 S3 服务都需要给 bucket 配 CORS 允许 `chrome-extension://*` origin。这是用户最常见的踩坑点 → [docs/user/IMAGE_HOSTING.md](../user/IMAGE_HOSTING.md) 单独写了详细的 per-provider CORS 配置指南。

### 4.9 SW 状态缓存

SW 容易被 Chrome 回收（30s 空闲）。但 popup 与 SW 通过 `chrome.runtime.sendMessage` 维持长连接期间 SW 保活。

我们在 SW 里用模块级变量 `lastCapture` 缓存 `{ article, images }`，让 popup 的"两步式"（先提取、再保存）能拿到 image bytes 不重复下载。同样的模式 v0.8 起加了第二个槽位 `lastFragment`，与 `lastCapture` 完全独立，让两种捕获模式互不污染。

**风险**：popup 关闭后 30s SW 死了，缓存丢。下次再保存只能重新提取。**这是 MVP 接受的代价**。

### 4.10 拖拽选取（Fragment Clip）架构（v0.8+）

整篇文章模式只擅长"一整篇结构化文章"。拖拽选取补足"任意一块"的捕获 —— 单条 tweet、单张图、一段引用、一个代码块 —— 落到与 `articles/` 平级的 `clips/`。

**用户流（与整篇文章流并存）**：

```
popup [选取内容]
  ↓ 1. preflight: isInjectableUrl + ping content script  ← 失败留页报错
  ↓ 2. 通过则 popup 关闭，发 START_FRAGMENT_MODE
content script: startSelectorMode (selector-ui.ts)
  ↓ 鼠标变十字 + 顶部 hint 横幅 + 聚光灯遮罩
  ↓ 用户拖矩形 → 松手
  ↓ 确认工具栏（icon+label，options sidebar 同语言）
  ↓ [捕获] → extractFromRect (fragment-extract.ts)
  ↓ 50% 重叠候选 + LCA 算法 → outerHTML 快照
  ↓ ExtractedFragment 通过 sendResponse 回到 background
SW: processFragment (pipeline.ts)
  ↓ fetchAllImages → 可选 S3 上传 → katex → rewrite → turndown
  ↓ 写到模块级 lastFragment 缓存
  ↓ tryOpenPopup() —— Chrome 127+ 自动重开 popup
popup 重开 → checkForPendingFragment → GET_LAST_FRAGMENT
  ↓ 拿到 CapturedFragment → fragmentToArticleShape 适配 → 渲染 review UI
  ↓ 用户编辑 tags（默认空）→ 可选 [✨ AI 增强] → [保存到 GitHub]
SW: saveLastFragment → buildClipPath → clips/YYYY-MM-DD-{slug}/index.md
```

**模块边界**：

- `src/content/selector-ui.ts`：纯 UI 组件。挂遮罩、画矩形、确认工具栏。**接口纯输入纯输出**：`startSelectorMode(labels)` 返回 `Promise<SelectorResult>`。`labels: SelectorPrompts` 是必填，避免英文 fallback 泄漏到生产
- `src/content/fragment-extract.ts`：纯算法。`extractFromRect(rect)` 返回 `ExtractedFragment`。无 DOM 副作用、可单测
- `src/background/pipeline.ts: processFragment + saveLastFragment + enhanceLastFragment`：与 `processArticle / saveLastCapture / enhanceLastCapture` 平行，复用 `fetchAllImages` / `uploadImagesToHosting` / `parseContentHtml` / `documentToMarkdown` / `commitFiles`
- `src/lib/messaging/types.ts`：新消息类型 `START_FRAGMENT_MODE` / `GET_LAST_FRAGMENT` / `ENHANCE_LLM_FRAGMENT` / `SAVE_FRAGMENT_TO_GITHUB` / `PING_CONTENT_SCRIPT`；新数据类型 `CapturedFragment` / `EnhanceLLMFragmentResult`

**矩形 → DOM 子树算法（核心创新点）**：

1. 拖出 viewport 坐标 `{x, y, w, h}`
2. `document.querySelectorAll('*')` + `getBoundingClientRect()` 过滤：**元素自身 ≥ 50% 面积落在矩形内**的候选集
3. 在候选集里两两求 **Lowest Common Ancestor**（用 `Node.compareDocumentPosition` 或向上 walk parentNode）
4. 取该 LCA 的 `outerHTML`（**快照**而非 reference，避免 SPA 后续重渲染破坏数据）
5. 推断 `fragmentType`：`<img>` 单独 → `'image'`；纯文本（textContent>50 + 无非 text 子节点）→ `'text'`；匹配 `article[role="article"]` 等 → `'element'`；其它 → `'mixed'`

**为何用 LCA 而不是直接框内元素**：避免漏掉横跨矩形的父容器（比如 `<article>` 大部分在外、内部 5 段都在内）；让选区"挑大块"。

**preflight 设计（关键 UX）**：

popup 点 [选取内容] 后立即关闭，但失败响应回到关闭的端口会被 Chrome 静默丢弃。所以**关闭前**做三道安检：

1. `chrome.tabs.query` 拿活动 tab
2. `isInjectableUrl(tab.url)` 检查 chrome:// / edge:// / devtools:// 等
3. `chrome.tabs.sendMessage(tab.id, { type: 'PING_CONTENT_SCRIPT' })` 确认内容脚本已注入（页面在扩展安装前加载会失败，提示用户刷新）

任何一步失败 → 在 popup 内 `showExtractError(...)` 显示错误，**不关闭**。三步全过 → 关闭 popup + fire `START_FRAGMENT_MODE`。

**i18n 关键修复**：

`_locales/*/messages.json` 必须列入 `web_accessible_resources`。content script 运行在网页源（非扩展源），`fetch(chrome.runtime.getURL(...))` 跨源访问扩展资源需 web-accessible 白名单。漏配会让 `loadLocale` 静默失败 → `t()` 兜底走 `chrome.i18n.getMessage(default_locale='en')` → in-page UI 永远英文。

**数据 schema 细节**：

```ts
interface CapturedFragment extends ExtractedFragment {
  markdown: string;
  frontmatter: string;     // 含 fragment_type 字段，无 author
  document: string;        // 包含 "> Clipped from [URL](URL)" 引用块
  tags: string[];          // 默认空，用户编辑或 LLM 生成
  imageStats: ImageStats;
  excerpt: string | null;  // 默认 null，LLM summary 任务覆盖
}
```

**与 article 路径的差异化决策**：

- **excerpt 默认 null**：article 有 Readability 抓的 excerpt（结构化解析过），fragment 的 textContent.slice(0, 200) 往往是噪音（按钮文本 / 用户名 / 时间戳），不如 null + LLM 摘要
- **tags 默认空**：article 有页面 meta 的 suggestedTags，fragment 没有"页面级"meta 可推断
- **clips/ 与 articles/ 平级**：故意分开，方便 git path filter / Obsidian folder / Hugo content type 分别维护

**fallback 三大铁律**（与 article 路径一致）：

1. content script 不可注入 / 未加载 → preflight 拦截，留页报错
2. 选区算法找不到合理 LCA（候选集为空）→ 报错，不写脏数据
3. LLM 增强失败 → 单任务静默 + warnings 数组 → popup 显示橙色警告条，仍可保存当前结果

---

## 5. 已知约束 / 踩坑记录

| 限制 | 原因 / 应对 |
|---|---|
| **GFM tables 在 linkedom 上崩溃** | 用 `node.rows[0]` 但 linkedom 不实现 `.rows`。已自写 `table-rule.ts` 绕开 |
| **SW bundle 416KB（gzip 213KB）** | linkedom + turndown + pinyin-pro 占大头。可接受（SW startup 不频繁） |
| **`[hidden]` 与作者 CSS 冲突** | `display: flex` 同优先级会胜过 `[hidden] { display: none }`。已在 popup/options.css 加 `[hidden] { display: none !important; }` |
| **PROGRESS 事件可能晚于 sendResponse** | 用 `operationInFlight` 标志位守卫，任务结束后忽略晚到的 PROGRESS |
| **chrome:// 等受限页面不能注入** | content script 不工作。pipeline 用 `isInjectableUrl(url)` 拦截（共享 util，背景 + popup 单一来源），给友好提示。v0.8 起 fragment 选取流程也加了同样的 preflight + content script ping。**未来可加 offscreen document 兜底** |
| **content script 跨源访问扩展资源** | MV3 规则：网页源 fetch `chrome-extension://...` 资源必须列入 `web_accessible_resources`。`_locales/*/messages.json` v0.8 起加入白名单，否则 in-page UI 的 i18n 会静默 fallback 到英文 |
| **图片 CDN 防盗链 (403)** | 当前不处理，失败保留远程 URL。**未来可用 declarativeNetRequest 加 Referer header** |
| **Translator 模型首次需下载 ~25MB** | popup 显示 "翻译标题（首次会下载模型）" 提示用户 |
| **GitHub rate limit 5000/h** | 单篇约 50 req，正常远低于上限。403 + `X-RateLimit-Remaining=0` 时可加提示，目前未做 |
| **没初始化 git** | 项目根目录不是 git 仓库；建议尽早 `git init` 备份 |

---

## 6. 扩展点（哪儿加新功能）

| 想做什么 | 改哪里 |
|---|---|
| 加新的 markdown 转换规则 | `src/lib/convert/turndown.ts` 内 `service.addRule(...)` 或新建独立 rule 文件 + 在 `getService()` 注册 |
| 加新的标签来源 | `src/lib/extract/tags.ts` 内 `suggestTags()` 加新分支 |
| 加新的站点 → 标签映射 | `src/lib/extract/tags.ts` 顶部 `SITE_TAG_MAP` |
| 改 GitHub 提交策略（如开 PR） | `src/lib/github/git-data.ts` 加 `createPullRequest`；pipeline `saveLastCapture` 调用 |
| 加历史记录 | 新建 `src/lib/storage/history.ts` 用 `chrome.storage.local`；popup 加历史 tab |
| 加多仓库支持 | 改 `Settings` 类型为数组；options 加列表管理；popup 加仓库选择下拉 |
| 加图片 base64 内嵌选项 | `src/lib/images/rewrite.ts` 加分支；options 加复选 |
| 把 markdown 编辑器塞 popup | popup 引入 textarea / CodeMirror，提交时用编辑后的内容 |
| 新的进度阶段 | `messaging/types.ts` 的 `ProgressStage` 加值 + popup `STAGE_LABEL` + `STAGE_TO_STEP` 归到对应 wizard step |
| 新的消息类型 | `messaging/types.ts` 的 `Request`/`Response` 联合 + `background/index.ts` 路由 + 对应 pipeline 函数 |
| 加 LLM provider | 新建 `src/lib/llm/client-{name}.ts` 实现 `LLMClient` 接口；在 `client.ts` 工厂注册；`LLMProvider` union 加值；options 表单 select 加项 |
| 加 LLM 任务 | `prompts.ts` 加 prompt + sanitize；`enhance.ts` 加 enhanceXxx；`pipeline.ts: collectEnabledTasks` 加分支（同时影响 article 与 fragment 路径）；`Settings.llm.features` 加字段；options 表单加复选框 |
| 加图床 provider | `src/lib/images/upload-{name}.ts` 实现 upload + test；`Settings.imageHosting` 加 provider 类型；options 表单加 select 项；pipeline `uploadImagesToHosting` 按 provider 分发 |
| 调整选区算法（候选阈值 / 类型推断） | `src/content/fragment-extract.ts` 内 `findCandidates` 的 50% 重叠常数 / `inferFragmentType` 的判定规则 |
| 调整选区视觉 | `src/content/selector-ui.ts` 内 `mount` / `mkBtn` —— 视觉语言已与 options sidebar 同步，调整请同时更新两侧 |

---

## 7. 测试覆盖

```
tests/unit/
├── slug.test.ts             14 cases   slugify / buildArticlePath / buildClipPath
├── hash.test.ts             19 cases   SHA-256 / Content-Type → ext / 文件名冲突
├── base64.test.ts            6 cases   ArrayBuffer → base64
├── katex.test.ts             7 cases   .katex / .katex-display / MathJax 兼容
├── tags.test.ts             23 cases   normalize / meta / OpenGraph / JSON-LD / 站点映射
├── llm-parsers.test.ts      35 cases   parseTagsResponse / sanitizeSummary / sanitizeSlug / unwrapFencedMarkdown
├── llm-client.test.ts       12 cases   OpenAI + Anthropic clients (200 / 401 / 超时 / shape 错)
├── sign-s3.test.ts          33 cases   AWS V4 signature (含 AWS 官方文档 known-answer)
│                                        + composeKey / composePutUrl / composePublicUrl
└── fragment-extract.test.ts  9 cases   LCA 算法（empty / single / siblings / 跨层 / 祖先含后代）
                                        + buildSelectorPath
                             ───
                            158 cases (vitest run)
```

**未测试**：网络请求、Chrome API、UI 交互。这些靠手动端到端验证。
