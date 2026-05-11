# 架构

## 1. 系统定位

**Magpie** 是一个 Chrome MV3 扩展，把任意网页的正文一键转成 Markdown 并提交到用户配置的 GitHub 知识库仓库，包含原图下载、frontmatter 元数据、标签自动建议、中文标题翻译，以及可选的 AI 增强（自定义 LLM 自动提取 tags / 生成摘要 / 优化 slug / 整理 markdown）。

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
│   │   └── extract.ts          # 注入页面：Readability + 三层兜底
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
│   │       └── error.ts        # describeError(err) 含 stack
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

我们在 SW 里用模块级变量 `lastCapture` 缓存 `{ article, images }`，让 popup 的"两步式"（先提取、再保存）能拿到 image bytes 不重复下载。

**风险**：popup 关闭后 30s SW 死了，缓存丢。下次再保存只能重新提取。**这是 MVP 接受的代价**。

---

## 5. 已知约束 / 踩坑记录

| 限制 | 原因 / 应对 |
|---|---|
| **GFM tables 在 linkedom 上崩溃** | 用 `node.rows[0]` 但 linkedom 不实现 `.rows`。已自写 `table-rule.ts` 绕开 |
| **SW bundle 416KB（gzip 213KB）** | linkedom + turndown + pinyin-pro 占大头。可接受（SW startup 不频繁） |
| **`[hidden]` 与作者 CSS 冲突** | `display: flex` 同优先级会胜过 `[hidden] { display: none }`。已在 popup/options.css 加 `[hidden] { display: none !important; }` |
| **PROGRESS 事件可能晚于 sendResponse** | 用 `operationInFlight` 标志位守卫，任务结束后忽略晚到的 PROGRESS |
| **chrome:// 等受限页面不能注入** | content script 不工作。pipeline 用 `isInjectable(url)` 拦截，给友好提示。**未来可加 offscreen document 兜底** |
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
| 加 LLM 任务 | `prompts.ts` 加 prompt + sanitize；`enhance.ts` 加 enhanceXxx；`pipeline.ts: collectEnabledTasks` 加分支；`Settings.llm.features` 加字段；options 表单加复选框 |
| 加图床 provider | `src/lib/images/upload-{name}.ts` 实现 upload + test；`Settings.imageHosting` 加 provider 类型；options 表单加 select 项；pipeline `uploadImagesToHosting` 按 provider 分发 |

---

## 7. 测试覆盖

```
tests/unit/
├── slug.test.ts             14 cases   slugify / buildArticlePath
├── hash.test.ts             19 cases   SHA-256 / Content-Type → ext / 文件名冲突
├── base64.test.ts            6 cases   ArrayBuffer → base64
├── katex.test.ts             7 cases   .katex / .katex-display / MathJax 兼容
├── tags.test.ts             23 cases   normalize / meta / OpenGraph / JSON-LD / 站点映射
├── llm-parsers.test.ts      35 cases   parseTagsResponse / sanitizeSummary / sanitizeSlug / unwrapFencedMarkdown
├── llm-client.test.ts       12 cases   OpenAI + Anthropic clients (200 / 401 / 超时 / shape 错)
└── sign-s3.test.ts          33 cases   AWS V4 signature (含 AWS 官方文档 known-answer)
                                        + composeKey / composePutUrl / composePublicUrl
                             ───
                            149 cases (vitest run)
```

**未测试**：网络请求、Chrome API、UI 交互。这些靠手动端到端验证。
