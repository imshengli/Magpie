# Magpie · 拖拽选取使用指南

> **拖拽选取（Fragment Clip）**让你抓页面任意一块（单条 tweet、一张图、一段引用、一个代码块），保存为独立的 markdown 文件，与"整篇文章"模式平级。
> 本文是面向用户的使用手册。要看完整设计与算法细节，去 [ARCHITECTURE.md](../dev/ARCHITECTURE.md#410-拖拽选取-fragment-clip-架构-v08) 的 §4.10 段落。

---

## 它解决什么问题

整篇文章模式（Readability）只擅长抓**一整篇**结构化文章。现实中很多场景不适合：

- ❌ Twitter / X timeline 里的**某一条** tweet —— 抓整页会带 50 条无关推文
- ❌ Medium / 公众号正文里的**某一段引用** —— 整篇太长，只想存核心论断
- ❌ 一张漂亮的**架构图 / Meme** —— 整篇文章没必要
- ❌ Stack Overflow 里**某个代码块** —— 上下文太多
- ❌ 论文 PDF 转 HTML 后的**某个表格** —— 只要这部分

**拖拽选取**：在页面上画矩形 → Magpie 自动识别框内 DOM 子树 → 提取为独立 markdown clip 保存到 GitHub `clips/YYYY-MM-DD-{slug}/`。

---

## 怎么用

### 第 1 步：触发选取模式

在任意网页点 Magpie 图标 → popup 里点 **[选取内容]**。

popup 会自动关闭，页面顶部出现提示横幅："拖拽选择区域 · ESC 取消"。

> **不支持的页面**：chrome:// / edge:// / chrome-extension:// / Web Store 等浏览器特权页面无法注入选区 UI，popup 会留页显示错误而非静默关闭。

### 第 2 步：拖矩形

按住鼠标左键拖出一个矩形，框选你想要的内容：
- 选区会被聚光灯效果突出（外部变暗，选区内透出页面原色）
- 可以拖任意大小，覆盖一段文字、一张图、一个组件都行
- 太小的选区（<24×24 px）会被识别为"误点"并提示重画

### 第 3 步：在确认工具栏选操作

松开鼠标后选区下方浮出 3 个图标按钮：

| 按钮 | 作用 |
|---|---|
| ✓ **捕获** | 确认这块选区，进入提取流程 |
| ↺ **重新选择** | 取消当前选区，重新拖一个 |
| ✕ **取消** | 整个退出选取模式（等同 ESC） |

按 **捕获** 之后页面上会出现一个"已捕获 · 点击扩展图标查看"的提示 toast，**popup 会自动重开**（Chrome 127+）。如果没自动开，按提示手动点扩展图标。

### 第 4 步：在 popup 里编辑 + 保存

popup 重开后跳到与"整篇文章"完全相同的 review 界面：
- 看 markdown 预览
- 编辑 tags（默认空）
- 可选 [✨ AI 增强] 让 LLM 生成 tags / 摘要 / slug / 整理 markdown 格式
- 点 [保存到 GitHub]

几秒后看到绿色 commit 链接，clip 已经在你的仓库里。

---

## 保存到哪里

```
your-repo/
├── articles/                              ← 整篇文章（旧）
│   └── 2026-05-08-how-to-build-rag/
│       ├── index.md
│       └── images/...
└── clips/                                 ← 选取片段（新，v0.8+）
    └── 2026-05-12-sam-altman-on-gpt5/
        ├── index.md
        └── images/...
```

`clips/` 与 `articles/` **平级独立**，方便你将来分别维护或检索。

`index.md` 长这样：

```markdown
---
title: "Sam Altman on GPT-5 pricing"
source_url: "https://twitter.com/sama/status/..."
captured_at: "2026-05-12T10:30:00Z"
fragment_type: "element"
tags: ["openai", "gpt-5"]
excerpt: null
---

> Clipped from [https://twitter.com/sama/status/...](https://twitter.com/sama/status/...)

实际推文 markdown 内容...
```

**与整篇文章 frontmatter 的差异**：
- 多一个 `fragment_type` 字段（`text` / `image` / `element` / `mixed`，自动识别）
- 没有 `author`（fragment 一般不可靠地推断作者）
- `excerpt` 默认 `null`（拖拽选区前 200 字往往是噪音；用 [✨ AI 增强] 让 LLM 生成真正的摘要）
- 正文上方额外一行 `> Clipped from [URL](URL)` 引用块，标注来源

---

## fragment_type 是什么

Magpie 会自动给选区分类：

| 类型 | 触发条件 | 典型场景 |
|---|---|---|
| `image` | 选区根节点是 `<img>` | 单张图片 |
| `text` | 选区是纯文本（textContent 长 > 50，无非 text 子节点） | 一段引用 / 长段落 |
| `element` | 匹配 `article[data-testid="tweet"]` / `article[role="article"]` 等 | 单条 tweet / 帖子 / 卡片 |
| `mixed` | 上述都不是 | 图文混排 / 复合组件 |

字段写到 frontmatter 后，未来你可以用 grep / jq 按类型检索（例如"找出所有抓的 tweet"）。

---

## AI 增强支持

v0.8.0 起，**fragment 模式也能跑 AI 增强**（与整篇文章共用一套 LLM 流水线）：

| 任务 | 输入 | 效果 |
|---|---|---|
| **summary（摘要）** | fragment markdown | 写到 frontmatter `excerpt` |
| **tags（标签）** | fragment markdown | 替换默认空标签 |
| **slug** | fragment title | 生成更语义化的英文文件夹名 |
| **format-md（整理 markdown）** | fragment markdown | 修复格式 |

**何时点 AI 增强 vs 直接保存**：
- 短 tweet / 单图 → 大概率 [直接保存] 即可
- 一段技术论断 / 长引用 → [✨ AI 增强] 生成摘要、tags、slug，价值大

LLM 失败不阻塞 —— 单任务失败会显示橙色警告条 "⚠ AI 增强部分失败：摘要（HTTP 400）"，你仍可保存当前结果。

详见 [AI_ENHANCEMENTS.md](./AI_ENHANCEMENTS.md)。

---

## 选区识别算法（拖矩形 → DOM 子树）

简短说：

1. 拖出矩形得到 viewport 坐标 `{x, y, w, h}`
2. 遍历页面所有元素，过滤出**自身 ≥ 50% 面积落在矩形内**的候选集合
3. 在候选集里找 **Lowest Common Ancestor (LCA)**
4. 取该 LCA 的 `outerHTML` 作为 fragment 源 HTML
5. 经 turndown 转 markdown，下载/重写图片，与整篇文章流水线汇合

**为什么用 LCA 而不是直接扫所有元素**：避免漏掉横跨矩形的父容器（比如 `<article>` 大部分在外但里面的多段都在内）；让选区"挑大块"而不是挑零碎。

**已知边界**：
- 矩形横跨大半屏幕（>70% viewport）时 LCA 可能直接是 `<body>`，结果包含整页 → 提示用户重画
- 跨 iframe / Shadow DOM 的选区当前不穿透，会降级提取顶层可见部分

---

## 隐私 & 安全

- 与整篇文章模式**完全相同**的隐私策略：
  - 抓到的 HTML 在 service worker 内本地处理，不上传任何中间服务
  - 图片下载也是本地 fetch
  - 只有 GitHub PUT（去你自己的仓库）+ 可选 LLM 调用（去你自己配置的 endpoint）会跨网络
  - 详见 [PRIVACY.md](./PRIVACY.md)

---

## 常见问题

### 拖完矩形后 popup 没自动重开

Chrome 127+ 才支持 service worker 主动调 `chrome.action.openPopup()`。旧版 Chrome 静默拒绝，但你会看到页面上"已捕获 · 点击扩展图标查看"的 toast 提示，手动点图标即可。

### "选区太小，请重新框选"

矩形宽或高 < 24 px 会触发，避免误点击当作有效选区。再画大一点就行。

### 选完后 markdown 里什么都没有

可能矩形主要覆盖的是图片懒加载占位（无 `src`）或被 CSS 隐藏的元素。换个区域重选；或先滚动让内容真实加载完再框选。

### 想抓的内容横跨页面多区，能多选吗？

当前不支持多选。可以画一个能覆盖所有目标的大矩形，让 LCA 算法找出公共祖先；或分多次抓多个 clip。多选合并是 ROADMAP 里的探索项。

### clips/ 和 articles/ 能否合并存？

两者**故意分开**：方便用 git path filter / Obsidian folder note / Hugo content type 分别维护。短时间内不会合并。如果你只要其中一类，可以在你的知识库工具里单独索引该目录。

### 拖拽过程能用键盘取消吗

可以，按 `ESC` 随时退出选取模式。

---

## 关闭这个功能

无需关闭。如果不点 [选取内容]，整个 fragment 流水线就不会触发，与之前版本行为一致。

---

## 反馈

遇到 bug、想要新能力（比如多选、跨 iframe 提取、PDF 区域捕获等），到 [magpie.featurebase.app](https://magpie.featurebase.app) 提反馈或投票。
