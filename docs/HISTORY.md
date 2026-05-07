# 演进日志

按时间从早到晚记录 9 个开发阶段 + 后续增强（v0.2 / v0.3 / 修复批次）。每条包含**新建/修改文件**、**关键决策**、**踩坑**。

> 想看当前架构的最新形态：[ARCHITECTURE.md](./ARCHITECTURE.md)
> 想看未来要做什么：[ROADMAP.md](./ROADMAP.md)

---

## 阶段 1：项目骨架（2026-05-07）

**新建**：`package.json`、`tsconfig.json`、`vite.config.ts`、`src/manifest.ts`、`src/background/index.ts` 占位、`src/popup/*` 占位

**关键决策**：
- TS 配 `noUncheckedIndexedAccess` + `verbatimModuleSyntax`
- popup 用原生 HTML/CSS 不引 React
- crxjs 处理 MV3 manifest 多入口

**踩坑**：popup.ts 里 DOM 元素命名为 `status` 撞了 `window.status` 全局，必须改名

---

## 阶段 2：Options 页 + Settings 存储

**新建**：`src/types/settings.ts`、`src/lib/storage/settings.ts`、`src/options/*`

**关键决策**：
- 用 `chrome.storage.local`（不用 sync，避免 token 多设备同步泄漏风险）
- `getSettings()` 始终返回非 null 对象，缺字段用 `EMPTY_SETTINGS` 兜底
- popup 用 `chrome.storage.onChanged` 监听，options 改了 popup 自动刷新

---

## 阶段 3：Content script 提取 + 消息通道

**新建**：`src/lib/messaging/types.ts`、`src/lib/extract/image-urls.ts`、`src/content/extract.ts`、`src/background/pipeline.ts`

**关键决策**：
- Content script 通过 manifest 自动注入到 `<all_urls>` + `document_idle`
- Readability 操作 `document.cloneNode(true)` 避免污染原 DOM
- 图片 URL 从 Readability 输出的 cleanedHTML 解析（不是原始 DOM）
- `isInjectable(url)` 拦截 `chrome://` 等

**消息流**：
```
popup → CAPTURE_TAB → SW → chrome.tabs.sendMessage(tabId, EXTRACT)
                  → content/extract.ts → Readability → 回传
```

**踩坑**：`chrome.tabs.sendMessage` 在没 content script 的页面会 reject，必须 try/catch 给友好错误

---

## 阶段 4：HTML → Markdown

**新建**：`src/lib/convert/turndown.ts`、`src/lib/convert/frontmatter.ts`、`src/types/turndown-plugin-gfm.d.ts`

**关键决策**：
- **SW 跑 turndown 的方法**：用 `linkedom` 解析 HTML，传 `document.body` 给 turndown
- 不 polyfill 全局 `DOMParser`（避免 ESM 加载顺序坑）
- HTML 包装：`<!DOCTYPE html><html><body>${html}</body></html>`
- frontmatter 字符串始终用双引号包裹

**踩坑**：turndown **不能直接 turndown(htmlString)**，因为内部需要 `DOMParser`。必须传 Node。

**事后修复（GFM tables 崩溃）**：
- 报错：`TypeError: Cannot read properties of undefined (reading '0')` at `turndown-plugin-gfm.es.js:73`
- 根因：GFM tables 规则用 `node.rows[0]`，linkedom 不实现 `.rows`
- 解法：弃用 `service.use(gfm)`，改成精选 `strikethrough` + `taskListItems`，自写 `table-rule.ts`
- 同时加 `src/lib/util/error.ts`，所有边界 catch 通过 `describeError(err)` 把 message + stack 一起回传

---

## 阶段 5：Slug 生成 + 路径规划

**新建**：`src/lib/slug/pinyin.ts`、`src/lib/slug/sanitize.ts`、`tests/unit/slug.test.ts`（14 用例）

**关键决策**：
- pinyin-pro 配置 `nonZh: 'consecutive'` 让英文连续保留
- 智能截断：末尾 hyphen 在 70%+ 位置则从 hyphen 处断开
- 全 emoji / 空字符串 → fallback 到 `untitled-{base36 timestamp}`
- 用本地时区日期（不是 UTC），避免半夜采集变次日

---

## 阶段 6：图片下载 + Hash + 路径重写

**新建**：`src/lib/util/concurrency.ts`、`src/lib/images/{fetch,hash,rewrite}.ts`、`tests/unit/hash.test.ts`（19 用例）

**关键决策**：
- 图片 fetch 走 SW（扩展 origin 默认绕 CORS）
- 并发 6 + 超时 15s
- DOM 改 `<img src>` 而非正则改 markdown
- SHA-256 截 8 hex（**不是 6**，6 hex 碰撞率 12%）
- 同 hash → 同文件名（dedup）；短前缀冲突 → 延长 10/12 hex
- 失败保留原 URL，markdown 仍可渲染
- `lastSuccesses` 模块缓存，阶段 7/8 复用 bytes 不重新下载

---

## 阶段 7：GitHub 客户端 + 测试连接

**新建**：`src/lib/github/{client,test-connection,types}.ts`，options 加 "测试连接" 按钮

**关键决策**：
- 不做实际写测试（不污染仓库）；写权限通过 `repo.permissions.push` 间接判断
- 测试当前**表单**值（不需先保存），便于试错
- 错误友好化：401→Token 无效；403→权限不足；404→仓库或分支不存在
- 泛型 `request<T>` 让调用方指定响应类型

---

## 阶段 8：Git Data API 四步原子提交 + 冲突处理

**新建**：`src/lib/util/base64.ts`、`src/lib/github/{git-data,conflict}.ts`、`tests/unit/base64.test.ts`（6 用例）

**关键决策**：
- 两步式 UX：先点"提取并转换"看预览，再点"保存到 GitHub"上传
- Git Data API 四步：`getRef → getCommit → blob×N → tree(base_tree) → commit → updateRef`
- **`base_tree` 是关键**：让 GitHub 在原 tree 基础上 patch，**否则会清掉仓库其它文件**
- 二进制图片用 base64 blob：`{ encoding: 'base64' }`
- 冲突处理：用 Contents API 探测 `articles/{date}-{slug}` 是否存在，存在则 `-2`/`-3`
- commit message 格式：`chore(article): {title}`

**踩坑**：
- SW bundle 188KB → 406KB（gzip 209KB），主要是 pinyin-pro 字典；接受
- `client.owner`/`repo`/`branch` 之前是 private，conflict.ts 要拼路径，必须暴露 getter
- `encodePath()` 折叠路径段时分段 `encodeURIComponent`，**保留 `/`**

---

## 阶段 9：进度反馈 + KaTeX + Readability 三层兜底

**新建**：`src/lib/convert/katex.ts`、`tests/unit/katex.test.ts`（7 用例）

**修改**：消息类型加 `ProgressEvent` + `ProgressStage`；fetch / git-data 加 `onProgress` 回调；popup 加进度区

**关键决策**：
- KaTeX **预处理**而非 turndown 规则：DOM 阶段提取 `<annotation encoding="application/x-tex">` 替换为文本节点 `$...$` / `$$...$$`
- 三层兜底顺序：等加载完成 → Readability → main/article/body 的 textContent
- 进度广播 vs port：选了简单的 `runtime.sendMessage` 广播
- 进度条 indeterminate 模式 CSS 动画，没有 current/total 时用滑块

**踩坑**：KaTeX 嵌套结构（.katex-display 包 .katex）必须先处理外层

---

## v0.2：标签自动建议（MVP 之上）

**新建**：`src/lib/extract/tags.ts`、`tests/unit/tags.test.ts`（23 用例）

**修改**：`ExtractedArticle.suggestedTags`、`CapturedArticle.tags`、`SAVE_TO_GITHUB { tags }`、popup 加 chip UI

**标签来源（按可信度排序）**：
1. `<meta property="article:tag">` (OpenGraph)
2. `<meta property="article:section">`
3. Schema.org JSON-LD `keywords` / `articleSection`（递归）
4. `<meta name="keywords">` / `news_keywords`
5. 站点映射（juejin → 掘金、github → github 等 12 站）

**关键决策**：
- 去重 + 上限 8 个
- 中文保留原样、英文统一小写
- chip UI 编辑实时同步预览的 frontmatter
- 保存时用 `lastArticle.frontmatter.replace(/^tags: .*$/m, ...)` 替换 tags 行

---

## v0.3：中文标题翻译为英文 slug

**新建**：`src/lib/slug/translate.ts`（Chrome 内置 Translator API 包装）

**修改**：`SAVE_TO_GITHUB` 加可选 `slugTitle`、`ProgressStage` 加 `'translating'`、popup 保存前调翻译

**关键决策**：
- 翻译在 popup（window 上下文 Translator API 稳定，SW 支持不一致）
- frontmatter `title:` 仍保留原文，**只是 slug 用英文**
- 三层兜底：API 可用 → 英文 / API 不可用 → pinyin / 非中文 → 直接 slugify
- `如何构建 RAG` → "How to build RAG" → `how-to-build-rag` ✅

---

## 修复批次：进度条不消失

**症状**：commit 成功后进度条仍显示"推送分支…"

**根因（伪修复）**：先以为是 PROGRESS 事件晚于 sendResponse（消息时序竞争），加了 `operationInFlight` 守卫。改完没解决

**真根因**：CSS specificity — `.popup__progress { display: flex }` 和浏览器默认 `[hidden] { display: none }` 同优先级，作者 CSS 永远赢用户代理 CSS。`progressEl.hidden = true` 设了，但 `display: flex` 还在生效

**最终修复**：popup.css / options.css 顶部加
```css
[hidden] { display: none !important; }
```

`operationInFlight` 守卫保留兜底真实的消息时序竞争。

---

## 测试统计变迁

| 阶段 | 总用例数 |
|---|---|
| 阶段 5（slug） | 14 |
| 阶段 6（hash）| 33 |
| 阶段 8（base64） | 39 |
| 阶段 9（katex） | 46 |
| v0.2（tags） | 69 |

最终 **69 个单测，5 个测试文件**，typecheck + build + test 全绿。

---

## 项目演进总结

```
v0.1 MVP        阶段 1-9    完工后能跑端到端流程
v0.2            标签自动建议
v0.3            中文标题翻译
v0.3.1          进度条 UI 修复
```

每个版本都保持 build + test 通过，未引入 breaking change。
