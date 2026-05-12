# Changelog

All notable changes to **Magpie** will be documented in this file.

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

> 后续版本由 `npm run changelog` 从 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/) 自动追加；只收 `feat:` / `fix:` / `perf:` 类型，内部 `chore:` / `docs:` / `refactor:` 不入此表。

---

## [0.8.0] - 2026-05-12

引入**拖拽选取**新捕获模式 —— 不再只能"抓整篇文章"，可以选取页面任意一块（单条 tweet、一张图、一段引用、一个代码块）独立保存。同时整顿 popup 按钮语义、给 LLM 失败加上用户感知。

### Features

- **拖拽选取（Fragment Clip）**：popup [选取内容] → 进入页面拖框模式 → 矩形 → DOM 子树（LCA 算法 50% 重叠候选 + 最低公共祖先）→ 保存到 `clips/YYYY-MM-DD-{slug}/index.md`，与 `articles/` 平级。详见 [FRAGMENT_CAPTURE.md](./docs/user/FRAGMENT_CAPTURE.md)
- **AI 增强 fragment 适配**：`enhanceLastFragment` 与 `enhanceLastCapture` 平行链路，4 个 LLM 任务（formatMd / summary / tags / slug）通用一份 `collectEnabledTasks` 实现
- **LLM 失败用户感知**：单任务失败不再被 `console.warn` 静默吞掉，作为 `EnhanceLLMWarning` 数组回传给 popup，渲染成橙色警告条 "⚠ AI 增强部分失败：摘要（HTTP 400）"
- **选取模式 preflight**：popup 关闭前检查 `isInjectableUrl` + ping content script，chrome:// / 未注入页面会留页显示错误而非静默关闭
- **Summary prompt 改写**：信息密度优先，禁用"讨论了/介绍了"等空泛动词，强制使用文章原词，单句 40-120 字

### UX

- **popup 按钮整顿**：`goAi` / `skipAi` 按 `aiCompleted` 切换文案的 hack 拆成 5 个独立 ID（`goSave / goAi / skipAi / confirmUpload / redoAi`），一职一按钮
- **error 状态对称**：所有 error 面板都加 [重置] 出口，不再有"卡住无路可退"的状态
- **重置按钮委托**：`[data-action="reset"]` 一个事件 handler 覆盖多按钮，新增/删除 reset 零 ts 改动
- **术语统一**："上传到 GitHub" → "保存到 GitHub" 全链路统一（stepper / 按钮 / 进度文案），S3 图床路径保留"上传"（语义不同）
- **"跳过 AI" → "直接保存"**：告诉用户会发生什么，不告诉用户不会发生什么
- **selector 工具栏视觉**：与 options 侧栏同语言（8px 圆角卡 + 6px 圆角按钮 + icon+label，灰调统一）

### Fixes

- **`_locales/*/messages.json` 加入 `web_accessible_resources`**：MV3 跨源 fetch 限制导致 content script 无法读 i18n locale，过去 selector 按钮永远是英文（fallback 到 manifest `default_locale`）。修复后跟随用户在设置里的语言偏好
- **turndown 净化**：转换前剥离 `<style>` / `<script>` / `<noscript>` / `<template>` / `<link>` / `<meta>`，避免内联 CSS / JS 文本污染 markdown
- **fragment excerpt 不再用 textContent.slice**：拖拽选区前 200 字往往是噪音（按钮文本、用户名、时间戳），改为初始 null，由 LLM summary 填充

### Tech

- 新文件：`src/content/selector-ui.ts`、`src/content/fragment-extract.ts`、`src/lib/util/url.ts`
- 新消息类型：`ENHANCE_LLM_FRAGMENT`、`PING_CONTENT_SCRIPT`
- 新类型：`EnhanceLLMWarning`、`EnhanceLLMFragmentResult`
- `CapturedFragment.excerpt` 字段化（持久化 LLM summary）
- `isInjectableUrl` 提到共享 util，背景 + popup 单一来源
- 9 新单测覆盖 LCA 算法（158 总数）

[0.8.0]: https://github.com/imshengli/Magpie/releases/tag/v0.8.0

---

## [0.7.1] - 2026-05-11

反馈通道与导航视觉的微调。

### Features

- **反馈系统从 GitHub Issues 切到 [Featurebase](https://magpie.featurebase.app)**：用户反馈 / 投票 / 路线图集中管理，降低提反馈门槛
- **options 侧栏导航图标统一为内联 SVG**：替换原本混杂的 emoji（大小不一致），跟 sidebar 视觉语言对齐

[0.7.1]: https://github.com/imshengli/Magpie/releases/tag/v0.7.1

---

## [0.7.0] - 2026-05-11

引入**图床支持**与 **About 介绍页**。把图片从 GitHub 仓库外移，文章 repo 体积大幅缩小。

### Features

- **图床支持（S3 兼容）**：可选把图片传到 AWS S3 / Cloudflare R2 / 阿里云 OSS / 腾讯云 COS / MinIO / B2 / Wasabi 等任何 S3 兼容 bucket。文章仓库只剩纯文本，体积大幅缩小。详见 [IMAGE_HOSTING.md](./docs/user/IMAGE_HOSTING.md)
- **AWS Signature V4 浏览器内签名**：自写 ~200 行 Web Crypto API 实现，不引入 aws-sdk / aws4fetch 等大型库
- **始终 path-style URL**：`<endpoint>/<bucket>/<pathPrefix><key>`，绕开 virtual-hosted style 的 per-provider 检测
- **fallback 铁律**：任何图上传失败 → 自动 fallback 到 GitHub 同仓库；所有图都失败 → 退化到关闭图床的旧行为；上传失败绝不抛异常出 `processArticle`
- **About 介绍页**：options 侧栏新增 About 视图，讲产品定位 + 适合谁用 + 隐私承诺
- **DESIGN.md 设计语言**：抽出 Magpie 视觉规范（主绿色、设计 token、组件惯例），便于一致迭代

[0.7.0]: https://github.com/imshengli/Magpie/releases/tag/v0.7.0

---

## [0.6.0] - 2026-05-09

引入**可选的 AI 增强（AI Boost）**层 —— 接入用户自己的 LLM API，自动提取 tags / 生成摘要 / 优化 slug / 整理 markdown 格式。

### Features

- **AI Boost 4 件套**（每个独立开关）：
  - **自动提取 tags**：从全文内容生成精准标签，替代页面 meta
  - **自动生成摘要**：写入 frontmatter `excerpt`，覆盖 Readability 抓的那段
  - **优化文章 slug**：替代 pinyin / Translator，生成更语义化的英文 slug（三段 fallback：LLM → Translator → pinyin）
  - **整理 markdown 格式**：修复表格断行、列表缩进、多余空白；输入 ≤ 8000 字硬上限避免大文章爆 token；输出长度 < 80% 输入则视为过度压缩，自动 fallback
- **双 provider 抽象**：`OpenAIClient`（OpenAI / DeepSeek / Kimi / Ollama / OpenRouter / SiliconFlow / Doubao / vLLM 等所有 OpenAI 兼容协议）+ `AnthropicClient`（Claude 系列直连）
- **并发策略**：4 个任务通过 `Promise.all` 真·并发，所有任务只读不可变输入，互不依赖，延迟 sum(N) → max(N)
- **fallback 三大铁律**：调用失败从不抛异常出 capture / save；任何字段失败 → 用原始非 LLM 路径；formatMarkdown 输出过短直接丢弃用原 markdown
- **隐私边界**：API Key 与 GitHub PAT 同等待遇放 `chrome.storage.local`，请求直达用户配置的 endpoint，无后端无遥测

[0.6.0]: https://github.com/imshengli/Magpie/releases/tag/v0.6.0

---

## [0.5.0] - 2026-05-08

options 页面重设计为侧栏布局。

### Features

- **侧栏导航式 options**：把单页表单拆成左侧导航 + 右侧视图（设置 / AI 增强 / 图床 / 使用引导 / 反馈 / 关于），未来加新功能不会让 options 越来越长
- **使用引导 + 使用反馈视图**：从原来散落在主页面的 onboarding 链接迁入侧栏，结构更清晰

[0.5.0]: https://github.com/imshengli/Magpie/releases/tag/v0.5.0

---

## [0.4.0] - 2026-05-08

引入 popup 三步向导 + 完整 i18n + onboarding 首次配置引导。

### Features

- **popup 三步向导（wizard）**：原本"提取并转换 → 保存到 GitHub"两个独立按钮重构为 stepper UI（提取 → AI / 跳过 → 保存 → 结果），状态可视化、阶段化进度条
- **i18n 框架**：基于 chrome.i18n + 自写 `t()`，覆盖 zh_CN / en；options 加语言选择器（auto / 中文 / English）
- **首次安装引导（onboarding）**：4 步向导（欢迎 → GitHub 准备 → 配置 → 完成），降低首次配置门槛
- **多尺寸 icon 套件**：16 / 48 / 128 三档，从 AI 源图统一生成
- **brand 调整**：UI / docs / i18n 字符串统一去掉 🐦 emoji，简化品牌呈现
- **多页面统一视觉**：onboarding + options 共用 720px 容器 + 24px padding 规范

### Fixes

- popup 30×30 logo 加到 header，brand 视觉一致
- onboarding.html 注册为 Vite input，CSS 正确 bundle
- 拆分 `opt_title`（浏览器 tab）/ `opt_heading`（H1），消除重复 Magpie 前缀
- options sidebar 的 Settings / Owner / Repository / Branch / PAT 字段标签补 zh_CN 翻译

[0.4.0]: https://github.com/imshengli/Magpie/releases/tag/v0.4.0

---

## [0.3.0] - 2026-05-07

首个公开发布版本。从零搭起 Chrome MV3 扩展，端到端实现"网页 → Markdown → GitHub 知识库"的完整链路。

### Features

- **正文提取**：基于 Mozilla Readability 三层兜底（等加载完成 → Readability → main/article/body 文本兜底）
- **Markdown 转换**：turndown 7.x + GFM（删除线 + 任务列表）+ 自写的 linkedom 兼容表格规则
- **KaTeX 数学公式**：识别 `.katex` / `.katex-display` / `script[type="math/tex"]`，输出 `$...$` / `$$...$$`
- **图片本地化**：SW 内并发下载（concurrency=6, timeout=15s），SHA-256 截 8 hex 命名，DOM 重写 `<img src>` 为相对路径，同 hash 自动 dedup
- **GitHub 原子提交**：Git Data API 四步流程（blob → tree → commit → ref），所有文件一次性进同 commit；目录冲突自动加 `-2`/`-3` 后缀
- **frontmatter 元数据**：`title` / `source_url` / `captured_at` / `author` / `excerpt` / `tags`，YAML 双引号转义
- **标签自动建议**：从 `<meta keywords>` / OpenGraph `article:tag` / Schema.org JSON-LD / 站点映射（掘金 / 知乎 / GitHub 等 12 站）多源汇总，去重 + 上限 8 个
- **chip 编辑 UI**：popup 里点 × 删除、输入框 Enter 添加，预览面板实时同步
- **中文标题翻译为英文 slug**：Chrome 内置 Translator API（Gemini Nano，本地 + 免费 + 私密），不可用时自动 fallback 到 pinyin-pro
- **进度反馈**：8 阶段实时进度条（提取 / 下载图片 X/Y / 转换 / 翻译 / 上传 X/Y / 创建 tree / commit / push）
- **设置页 + 测试连接**：表单校验、`chrome.storage.local` 实时同步、一键测试 GitHub Token + 仓库 + 分支可达性

### Tech

- TypeScript + Vite + `@crxjs/vite-plugin@2.0.0-beta.25`
- Manifest V3（minimum_chrome_version: 109）
- 5 个测试文件 / 69 个 vitest 单测（slug / hash / base64 / katex / tags）
- GitHub Actions 自动发版（push tag `v*` → typecheck + test + build + 打包 zip + 创建 release）
- Dependabot 周一自动追依赖

[0.3.0]: https://github.com/imshengli/Magpie/releases/tag/v0.3.0
