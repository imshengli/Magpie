# 路线图

记录已知问题 + 未来增强方向 + 扩展点。**不承诺什么时候做**，只是清单。

---

## 已知问题（Bug / 体验劣化）

| # | 问题 | 严重度 | 备注 |
|---|---|---|---|
| 1 | SW bundle 416KB（gzip 213KB） | 低 | linkedom + turndown + pinyin-pro 占大头。可考虑用 dynamic import 或 lazy load 拆分 |
| 2 | 图片 CDN 防盗链 (403) 直接失败 | 中 | 当前保留远程 URL。可用 `chrome.declarativeNetRequest` 给 fetch 加 Referer header |
| 3 | `chrome://` 等受限页面无 content script | 中 | 当前优雅报错（v0.8 起 fragment 选取也加了 preflight）。可用 offscreen document API 解决（chrome 109+） |
| 4 | SW 30s 空闲被 kill 后 lastCapture 丢失 | 低 | 用户必须重新提取再保存。可序列化到 `chrome.storage.session` 救援 |
| 5 | GitHub rate limit 5000/h 没主动检测 | 低 | 单篇 ~50 req，正常用不到上限。可在 403 + `X-RateLimit-Remaining=0` 时给提示 |
| 6 | 翻译模型首次下载没显示进度百分比 | 低 | Translator API 的 `monitor` 提供 downloadprogress 事件，可接入 |
| 7 | popup 关闭后看不到长任务结果 | 中 | v0.8 起 fragment 流程在选完后会尝试 `chrome.action.openPopup()` 自动重开（Chrome 127+），降级到页面 toast 提示 |
| 8 | fragment 选区横跨整页时 LCA 落到 `<body>` | 低 | 当前阈值 50% 重叠 + LCA 算法，未来加"选区 > 70% viewport 视为无效"的提示 |

---

## 待开发功能（按"对用户价值 / 实现成本"排序）

### 🔥 高价值低成本

#### A. 历史记录 / 已保存列表
**意图**：popup 多一个 tab "最近 20 条"，列出 `slug + 时间 + commit URL`，便于回顾。

**实现**：
- 新建 `src/lib/storage/history.ts` 存到 `chrome.storage.local`，环形缓冲 20 条
- popup HTML 加 tab 切换，新页面渲染列表
- 保存成功时往 history 推入 `{ slug, title, url, commitSha, savedAt }`

#### B. 多仓库支持
**意图**：技术文章 → A 仓库，生活随笔 → B 仓库，保存时下拉选。

**实现**：
- `Settings` 改成 `Settings[]` + `defaultRepoIndex`
- options 加列表管理（增删改）
- popup 在保存按钮旁加仓库下拉
- 可选高级：根据 URL 域名自动路由到对应仓库

#### C. 自定义 slug 输入框
**意图**：保存前可手动改文件夹名（万一翻译质量不满意）。

**实现**：
- popup 加可编辑 `<input>` 显示当前 slug，默认填翻译/pinyin 结果
- SAVE_TO_GITHUB 加 `customSlug?: string` 字段

### 🟡 中价值

#### D. 失败重试队列（脱机模式）
**意图**：网络断或 GitHub 超时时，把任务排队，下次联网自动重试。

**实现**：
- 新建 `src/lib/storage/queue.ts`，失败的 capture 序列化（含 markdown + 图片 base64）
- popup 显示队列长度
- SW 监听 `chrome.alarms` 或网络状态恢复时重试

**复杂度**：图片 bytes 序列化到 storage 的体积是问题，可能要分块或限定数量。

#### E. 防盗链图片处理
**意图**：让公众号 / 简书等防盗链 CDN 的图也能下载。

**实现**：
- `chrome.declarativeNetRequest` 在 fetch 时动态加 `Referer: <source_url>` header
- 失败重试一次

#### F. 受限页面 offscreen 兜底
**意图**：chrome:// / extension:// / Web Store 等页面也能提取（用文档 URL fetch 内容到 offscreen）。

**实现**：
- 新建 `src/offscreen/{offscreen.html, offscreen.ts}`
- SW 检测受限页面 → 创建 offscreen → 在 offscreen 跑 Readability
- 注意 manifest 加 `"permissions": ["offscreen"]`

#### G. KaTeX 公式渲染预览
**意图**：popup 预览面板里的 `$...$` 渲染成可视公式。

**实现**：popup 引入 `katex` 库，对预览 textContent 做后处理。

### 🟢 低价值或实验性

#### H. 多页合并（"知识体合集"）
**意图**：选 3 篇相关文章，合并成一个 MD（带每篇章节标题）一次提交。

#### H'. 多区域选取（fragment 多选合并）
**意图**：在拖拽选取模式下选 N 块区域，合并成一个 clip 提交。
**实现**：selector-ui 改成累加模式 → 每个选区独立 LCA → outerHTML 串联 + 分隔符。

> 原 #I "AI 摘要生成" 已通过 v0.6.0 的 [AI Boost](../user/AI_ENHANCEMENTS.md) 实现（用户配置自己的 LLM endpoint，覆盖 frontmatter `excerpt`）。
> 原 "拖拽选取保存" 已通过 v0.8.0 实现，详见 [FRAGMENT_CAPTURE.md](../user/FRAGMENT_CAPTURE.md)。

#### J. 自定义 frontmatter 字段
**意图**：用户在 options 里配自己的 frontmatter schema（如 `category`、`status: draft`）。

#### K. 自定义 turndown 规则（按域名）
**意图**：某些站点的代码块 / 公告框需要特殊规则，让用户给特定域名注入额外 turndown rule。

**实现**：options 配置 `siteRules: Record<hostname, RuleConfig[]>`，turndown 在 SW 内根据当前 article.sourceUrl 选择性应用。

#### L. PR 模式（不直接 push）
**意图**：每次保存开新分支 + 自动开 PR，便于审核。

**实现**：
- options 加单选：直接 push / 开 PR
- git-data.ts 加 `createBranch` + `createPullRequest`
- pipeline 根据配置走不同分支

---

## 性能优化机会

| 项 | 当前 | 可优化空间 |
|---|---|---|
| SW 启动时间 | linkedom (~140KB) + turndown (~50KB) + pinyin-pro (~200KB) 同步 import | 改 dynamic import：only load when CAPTURE_TAB triggered |
| 图片下载 | 并发 6 | 可调成可配置；或按域名分 bucket 并发 |
| GitHub blob 上传 | Promise.all（无并发限制） | 大量文件时可加 pLimit，避免突发 50+ 并发 |
| popup 重复 escapeHtml 调用 | 每次 render 调多次 | 写过一次轻量 template 函数 |
| frontmatter 重建 | 每次 tags 编辑都正则替换 | 可用结构化对象保存 frontmatter，序列化时再生成 |

---

## 不打算做的事（明确决定不做）

| 事 | 原因 |
|---|---|
| 不引入 React | popup 复杂度不够，原生 HTML/CSS 足够 |
| 不内嵌图片 base64（默认） | 体积爆炸，不利于 GitHub 渲染 |
| 不做云端账户系统 | 偏离 "本地优先 + GitHub 即后端" 的产品定位 |
| 不写 markdown 编辑器集成 | 用户应在自己的工具里编辑（Obsidian / VS Code），扩展只负责采集 |
| 不内置非 GitHub 后端 | 一次只解决一个问题；GitLab / 自建后端可以 fork |

---

## 升级路径（依赖更新）

定期检查：
- `@crxjs/vite-plugin` —— 现在用 v2 beta，正式版稳定后切换
- `vite` 5 → 6 —— 注意 plugin 兼容
- `turndown` 7.x —— 可能换更现代的 HTML→MD 库（如 `node-html-markdown`）
- `linkedom` —— 关注是否实现 `HTMLTableElement.rows`，能除掉自写的 table-rule

---

## 文档维护

- 加新功能时**同步更新** `docs/dev/ARCHITECTURE.md` 的相应章节
- 重大决策记一笔在 `docs/history/HISTORY.md`（追加在末尾，按时间倒序）
- ROADMAP 里完成的项目移到 HISTORY，删除条目
