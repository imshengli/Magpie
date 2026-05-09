# Magpie 项目纪事

> 这份文档是 Magpie 从一个想法到正经"对客产品雏形"的完整叙事记录。
> HISTORY.md 是技术节点日志；JOURNAL.md 是过程 + 决策 + 教训 + 协作模式。
> 想了解"为什么选 X 而不是 Y"、"那些日子里到底踩过什么坑"——读这份。

---

## 1. 缘起：从 fe-projects 审计跳到 Magpie

事情起点是想做一份对 `~/work/projects/fe-projects` 的代码审视。这个目录下放着 **39 个独立的 1688 金融前端仓库**（assets-fin-ces / cbu-instant / supply-chain / syb 等）。横评了其中 5 个最活跃的项目后，得出一个判断：

- 骨架统一（都是 `common + pages` 一个模子），但工具链严重漂移
- React 16/18 并存、`husky 0.14.3` 这种 2017 年的化石、`resolutions` 与 `overrides` 混用
- 多个 `package.json` 的 `repository.url` 全部错指向 `assets-fin-ces.git`（模板复制 anti-pattern）
- `assets-fin-ces` / `assets-fin-syb` 各有 4-6 个 800+ 行的"上帝文件"

修复路径列出来之后，用户决定**先放一边**，转而立项一个新工具：把网页文章一键转 Markdown 并提交到 GitHub 知识库。这个决定开启了 Magpie。

**经验**：审计输出的价值不是立刻动刀，而是把现状量化清楚后，让团队知道哪里有债。即使决定不还，也比模糊感觉到债强。

---

## 2. Day 1（2026-05-07）：从需求到 MVP

### 2.1 需求收敛（决策树）

通过 4 轮 AskUserQuestion 把模糊需求收敛成具体规格：

1. **输出方式**：上传到云端服务（不是下载 / 不是粘贴板）
2. **提取范围**：整篇文章自动识别正文（不是手动选 / 不是全 HTML）
3. **图片策略**：打包为文件夹（不是远程链接 / 不是 base64）
4. **技术栈**：TypeScript + Vite + 极简（不是 React / 不是纯 JS）
5. **云端**：GitHub 仓库（不是 OSS / 不是 Notion / 不是自建）
6. **slug**：日期 + 拼音化标题（不是哈希 / 不是手动）
7. **frontmatter**：title / source_url / captured_at / author / excerpt / tags
8. **冲突**：自动加 `-2` `-3` 后缀（不是覆盖）

每一步都用对比表把选项利弊摊开让用户选。**这是 AI 协作里最关键的一步——把"模糊愿望"转成"可执行 spec"**。

### 2.2 计划文档

在动手之前先写了：
- `PLAN.md`（实施计划，9 阶段拆分）
- `PROGRESS.md`（进度追踪 + 恢复指南，万一中断能从任意节点继续）

中途确实出现一次 API Error 中断，PROGRESS.md 救了场。

### 2.3 9 个开发阶段（具体看 HISTORY.md）

| 阶段 | 输出 | 关键技术决策 |
|---|---|---|
| 1 | 项目骨架 | TS + Vite + crxjs，strict + verbatimModuleSyntax |
| 2 | Settings 存储 | chrome.storage.local（不用 sync 防 token 泄漏）|
| 3 | content script + 消息通道 | Readability + manifest 自动注入 |
| 4 | HTML→Markdown | linkedom 给 SW 做 DOM 垫片 + turndown |
| 5 | slug + 路径 | pinyin-pro + 智能截断 + 本地时区 + 14 个单测 |
| 6 | 图片下载 | SHA-256 截 8 hex（不是 6 — 生日悖论）+ DOM 改 src |
| 7 | GitHub 客户端 + 测试连接 | 错误友好化 + 不污染仓库的连接验证 |
| 8 | Git Data API 四步原子提交 | base_tree 是关键 + 冲突自动 -2/-3 |
| 9 | 进度反馈 + KaTeX + 兜底 | 广播式 PROGRESS + DOM 预处理数学公式 |

### 2.4 走完 MVP 后的现场修复

一上来就遇到一个挺典型的踩坑：

> `TypeError: Cannot read properties of undefined (reading '0')` at `turndown-plugin-gfm.es.js:73`

根因：GFM tables 规则用 `node.rows[0]`，但 linkedom 不实现 `HTMLTableElement.rows` 这个 getter。

**第一次猜测**（错的）：以为是消息时序问题，加了 `operationInFlight` 守卫
**真根因**：CSS specificity——`.popup__progress { display: flex }` 和浏览器默认 `[hidden] { display: none }` 同优先级，作者 CSS 永远赢

后来又遇到"进度条不消失"也是同样的错误诊断路径。**教训**：症状像消息时序问题时，先看 CSS。`[hidden] { display: none !important; }` 这种保险栓平时就该加。

---

## 3. Day 2（2026-05-08）：产品化 + 打磨

### 3.1 第 1 波：让仓库"显得专业"
- LICENSE (MIT)
- PRIVACY.md（中英双语隐私政策，强调零遥测）
- Issue / PR 模板
- CONTRIBUTING.md + CODE_OF_CONDUCT.md (Contributor Covenant 2.1)
- CHANGELOG.md（conventional-changelog-cli 自动生成）

GitHub "Insights → Community Standards" 全部点亮 ✓。

### 3.2 第 2 波：让产品"看起来正经"
- **图标**：先尝试手画 SVG，效果像鸭子。换 ChatGPT-4o 生成（萌系喜鹊叼小纸条），sharp lanczos3 缩放成 16/48/128
- **README 升级**：加故事化"为什么写这个"段落、目录结构示例、对比表（vs MarkDownload / Obsidian Clipper / Notion / Pocket）、FAQ、致谢

### 3.3 第 3 波：用户体验
- **Onboarding 引导**：装完自动弹欢迎页，4 步引导（欢迎 → 准备 GitHub → 配置 → 完成）。表单复用 settings + testConnection，连接成功才解锁"保存并继续"
- **i18n 中英双语**：从 `chrome.i18n` 升级到自己加载 messages.json，因为 `chrome.i18n` 被 Chrome UI 语言锁死无法在扩展内覆盖

### 3.4 仓库迁移到 GitHub
- 改名 `web-to-md` → `Magpie`（喜鹊收集亮闪闪的东西，跟"收藏好文章"的隐喻对得上）
- `git init` + push 到 `git@github.com:imshengli/Magpie.git`
- 配 GitHub Actions 自动发版（push tag → typecheck/test/build → 打包 zip → 创建 release）
- 配 Dependabot 周一自动追依赖更新
- 重写 git 历史把工作邮箱替换为个人邮箱（`git filter-branch --env-filter`）
- 加 `.gitattributes` 折叠 lockfile diff，PR review 不再被 lockfile 几千行 diff 淹没

### 3.5 lockfile 内网 registry 事故

第一次发版时 GitHub Actions 卡在 `npm ci` 5+ 分钟。看日志：

```
npm http fetch GET https://registry.anpm.alibaba-inc.com/vitest/-/vitest-4.1.5.tgz
ETIMEDOUT
```

原来 `package-lock.json` 是在阿里内网生成的，**218 处 tarball URL 指向 `registry.anpm.alibaba-inc.com`**，公网 runner 根本访问不到。

修复路径迭代了三次：
1. **第一版**：加 `.npmrc` 锁定公网 registry，重新生成 lockfile
2. **用户反馈**：本地用阿里内网装得快，希望保留
3. **第二版（最终）**：删 `.npmrc`，让用户的 `~/.npmrc` 自由选择；workflow 加守卫——如果 push 上来的 lockfile 含内网 URL，CI 第一步就失败并打印修复命令

**教训**：开源项目的 lockfile URL 必须是公网可达的。"我本地能装"≠"CI 能装"。

### 3.6 一连串小打磨

最后的迭代周期都是用户反馈驱动的小修复：
- "🐦 这个删除"——批量从 9 个文件移除 emoji（第一次写的 Python 脚本太狠把所有双空格压成单空格毁了所有缩进，回滚后重写）
- "Settings/Owner/Repository/Branch/PAT 中文版没翻译"——原来是我偷懒留了英文，改成"中文 (English)"双语形式
- "设置页面没 logo"——之前 Edit 因 linter 同时修改文件而失败，重做后才生效
- "popup 顶部加 30×30 logo"——同样的 retry 模式

**协作模式观察**：用户的 UI 反馈非常具体（"40×40"、"30×30"、"padding 24px"），这种精确的设计指令大大降低了来回成本。

---

## Day 3（2026-05-08 晚）：popup 重做为 wizard（v0.4.0）

Day 2 收尾后，0.3.0 在 GitHub 跑通了，本来想休息。但用户对 popup 的进度条不满意——细长一根绿条加一行小字，"任务跑了"和"任务完成"的视觉区分太弱，"撒花的爽感"完全没有。

### 起点：进度条 → 点状 stepper + 撒花

第一版重做用了 4 个圆点（提取 / 翻译 / 上传 / 提交），点之间用细线连接，状态分四档：pending（灰）/ active（脉冲绿）/ done（打勾）/ error（红 ×）。后端 9 个 ProgressStage 折叠到 4 个点。提交成功时用纯 CSS 撒下 32 颗彩色粒子（不引外部依赖）。

写完后用户提了新想法："去掉进度条上方两个按钮"。这才意识到 stepper 只是表层，真正可以变的是整个交互形态。

### 收口为 wizard：3 步 + 每步只显当前内容

经过两轮讨论确定：
- **步骤数**：4 步压缩成 3 步（**提取 → 上传 → 结果**），翻译/解析路径/创建 commit/推送 ref 全部归入"上传"
- **交互模型**：每步一张独立卡片，**只显示当前步骤的内容和按钮**，stepper 当导航
- **按钮节奏**：用户只点 2 次（开始提取、保存到 GitHub），剩余的翻译/上传/提交一气呵成自动跑
- **错误恢复**：每步 error 子状态显示 [ 重试 ]
- **完成态**：第 3 步显示 commit 链接 + [ 再抓一篇 ]，撒花 32 颗

实现上，每个 panel 内部有 4 个子状态（pending / active / done / error），同时只显示一个；状态机在 popup.ts 中由 `runExtract()` / `runSave()` / `resetWizard()` 三个函数驱动。

### 三个 UX 微优化

收尾阶段连续做了三个细节优化：

**齿轮图标移到右上角**：底部的"设置"链接移到 header 右上角，inline SVG 齿轮（18×18），默认 60% 透明，hover 旋转 60°、不加背景色（更轻）。`title` 属性走 i18n，浏览器原生 tooltip 显示文案。

**Sticky 操作按钮**：当前 panel 成为滚动容器（`flex: 0 1 auto + max-height + overflow-y: auto`），`.panel__action` 用 `position: sticky; bottom: 0`。CSS 套路是用 `margin: 0 -16px + padding: 0 16px` 抵消 popup 的水平 padding，让按钮区背景横跨全宽。内容少时容器自然小不留白，内容多时按钮稳稳吸底。

**"页面未响应"错误恢复**：原本用户遇到 `err_no_response`（content script 还没加载）只能点"重试"——但重试还是失败。改成检测到这个错误时，按钮文案变 [ 刷新页面 ]，点击 `chrome.tabs.reload(activeTabId) + window.close()`，错误提示也变得更友好。`activeTab` 权限就够，不需要加 `tabs`。

### v0.4.0 发版

`npm version 0.4.0 --no-git-tag-version` → `chore(release): 0.4.0` → `git tag v0.4.0` → push commit + tag。GitHub Actions 自动跑 release workflow（typecheck / test / build / zip / 创建 release）。

**Day 3 沉淀的几条**：
- UI 重构有"层层加码"的节奏：进度条 → stepper → wizard。每一层都是用户用过上一层之后才能提出的下一步要求，不要试图一次到位
- sticky 元素 + 负 margin 抵消父 padding，是 popup 这种"边缘到边缘"按钮区的标准 CSS 套路
- 错误恢复的"按钮文案 + 行为"应当根据错误类型分流——"重试"按钮在 100% 重试还是失败的场景下是用户体验的刺
- 三类按钮反馈中，**透明度过渡 > 旋转 > 背景色变化**（用户确认了这个偏好）

---

## Day 4（2026-05-09）：options sidebar + AI Boost（v0.5 → v0.6）

Day 4 一天里发了两个版本，从纯 UI 重构跨到接入大模型。

### v0.5：options sidebar 布局

把单页表单改造成左右两栏的 sidebar 形态（220px + 自适应 content），加 hash 路由 `#/settings` `#/guide` `#/feedback`。新增"使用引导"和"使用反馈"两个栏目：

- **使用引导** 复用 onboarding 的 4 步内容但**阅读型**，第 3 步链 #/settings 不重复表单
- **使用反馈** 是 3 张外链卡片（GitHub Issues / Discussions / Email）

视觉上整个 1000px 卡片化（圆角 + 阴影 + overflow hidden），sidebar 浅灰背景，无中间 gap，背景色就是分区。默认路由保持 `#/settings`（老用户大概率改设置）。

### v0.6：AI Boost（这个项目最大的一次扩展）

让用户配自己的大模型 API（OpenAI 兼容 / Anthropic），LLM 帮 4 件事：自动提取 tags / 生成摘要 / 优化 slug / 整理 markdown。每个能力独立开关、调用失败静默 fallback。

**架构演进**（按用户决策三阶段，最终合并发版）：

1. **MVP（仅 tags）**：搭起整套基础设施 — 双 provider 客户端、设置 UI、调用闭环、fallback、进度反馈、i18n
2. **加 summary**：复用基础设施，1 小时
3. **加 slug + formatMarkdown**：扩展 prompts/parsers/enhance

但实际跑下来体验非常顺，4 个能力一次 ship 到 v0.6.0 而不是分三个版本。

**几个关键设计决策**：

- **API key 与 GitHub PAT 同等待遇**：chrome.storage.local，永不向 Magpie 仓库或第三方发送
- **prompt 跟 UI 语言**：中文 UI 给中文 prompt + 中文 tags，英文 UI 全英文。slug prompt 始终英文（让模型自己翻译标题）
- **fallback 三铁律**：从不抛异常出 capture/save；任何字段失败用原路径；`enhanceFormatMarkdown` 输出 < 80% 输入视为 LLM 砍内容自动丢弃
- **wizard 动态步骤**：AI 关 → 3 步、AI 开 → 4 步（提取 / **AI 增强** / 上传 / 结果）；AI 跑完回 extract done 让用户 review 再 [确认上传] [重新处理]
- **并发优化**：4 个 LLM 调用从 4 段串行改 `Promise.all`，延迟从 sum(N) → max(N)。代价是 slug/tags 不能依赖 LLM summary 的输出（改读 article.excerpt / markdown 等不可变输入），质量微降但延迟省 50-70%

**踩坑**：

- Anthropic 浏览器直连必须带 `anthropic-dangerous-direct-browser-access: true` header，否则 API 拒绝
- 早期 formatMarkdown prompt 不严格强调"不增删内容"，模型会偷懒做总结性输出。加 sanity check（输出长度 < 80% 输入丢弃）+ prompt 里黑名单/白名单方案后稳定
- enhanceLastCapture 改并发后，`reportProgress` 的串行文案没法逐一展示。改成 `llm_processing` 单一 stage + `current/total` 计数报告 "AI 处理中 1/4 → 2/4 → ..."

**沉淀**：

- 把 LLM 当成"增强层"而不是"核心层"——所有 AI 失败都不能影响主流程的稳定。设计时就把 fallback 当成第一公民
- 三阶段计划被合并发版，是因为 plan→implement 之间用户就能看到端到端体验，不需要等阶段 1 上线收集反馈再做阶段 2
- 大重构（popup wizard、options sidebar、AI Boost）连续做时，docs 同步更新很重要——否则下一次回来翻文档找不到 LLM 模块的来历

---

## 4. 关键设计决策（与权衡）

| 决策 | 替代方案 | 为什么选这个 |
|---|---|---|
| **linkedom 做 SW DOM 垫片** | jsdom（太大 + native 依赖）/ happy-dom（API 兼容性次） | 纯 ESM、240KB、turndown 兼容（除了 .rows）|
| **Git Data API 四步提交** | Contents API 一次一文件 | 多文件原子提交，commit 历史干净 |
| **SHA-256 截 8 hex** | 6 hex（碰撞 12%）/ 全 64 hex（太长） | 2000 张时碰撞 0.05%，可读性也好 |
| **DOM 改 img.src** | 正则替换 markdown URL | 嵌套 `]` `(` 让正则误伤，DOM 操作安全 |
| **图片 fetch 在 SW** | content script fetch | 扩展 origin 默认绕 CORS |
| **翻译在 popup** | SW 调 Translator API | window 上下文 Translator API 稳定 |
| **i18n 自己实现** | 全用 chrome.i18n | chrome.i18n 被 Chrome UI 语言锁死，无法在扩展内提供"指定语言"功能 |
| **不内嵌 base64 图片** | 纯文本自包含 | 体积爆炸，GitHub 也不会渲染 base64 |

---

## 5. 踩坑录（按时间）

### 5.1 build/dev 类
- popup.ts 命名 `status` 撞 `window.status` 全局
- pinyin-pro 字典让 SW bundle 从 188KB → 408KB（接受，SW 启动不频繁）
- TS strict + `noUncheckedIndexedAccess` 让数组下标默认是 `T | undefined`
- `verbatimModuleSyntax` 类型 import 必须用 `import type`

### 5.2 浏览器 API 类
- GFM tables 规则用 `node.rows[0]` 但 linkedom 没实现 `.rows` getter（崩）
- `chrome.runtime.sendMessage` PROGRESS 广播和 sendResponse 不严格 FIFO（用 `operationInFlight` 守卫）
- `[hidden]` 属性被作者 CSS `display: flex` 同优先级覆盖（必须 `!important`）
- `chrome.tabs.sendMessage` 在没 content script 的页面会 reject（必须 try/catch）
- `chrome.i18n.getMessage` 用浏览器 UI 语言，没法在扩展内覆盖

### 5.3 工程化类
- onboarding.html 通过 `web_accessible_resources` 暴露后，crxjs 把它当原始资源复制，没经过 Vite 的 HTML 处理（CSS link 没改成 hash 名）→ 必须显式加为 `rollupOptions.input`
- package-lock.json 的 `resolved` URL 是阿里内网，公网 CI 无法访问
- `git filter-branch --env-filter` 重写历史后 commit hash 全变，需要 `--force-with-lease` push（tag 推不动则用 `--force`）
- 用 `re.sub(r"  +", " ", s)` 删除文本时把所有 HTML/JSON 缩进的双空格也压成单空格（回滚 + 用精确字符串替换）

### 5.4 渲染逻辑类
- KaTeX 嵌套结构（`.katex-display` 包 `.katex`）必须先处理外层，否则内层会被二次处理
- Readability 输出的是 innerHTML（不含 html/body），传给 linkedom 前要 `<!DOCTYPE><html><body>...` 包装
- turndown **不能直接** `turndown(htmlString)`，因为内部需要 `DOMParser`，必须传 Node

### 5.5 部署类
- `default_locale: 'en'` 只是 fallback，Chrome 优先用 `_locales/<UI 语言>/messages.json`
- manifest 字段（name / description / action.default_title）用 `__MSG_xxx__` 由 Chrome 加载时解析，**无法在运行时切换**

---

## 6. 工程化经验

### 6.1 文件 / 函数尺寸约束
项目从一开始就立 Linus 风格的硬性规则：**单文件 ≤ 200 行，单函数 ≤ 20 行**。结果：
- 32 个源文件，最大的 `pipeline.ts` 也才 ~200 行
- 模块边界清晰（lib/convert / lib/extract / lib/github / lib/images / lib/slug / lib/util）
- 重构容易：找到位置就能改

### 6.2 测试策略
- **纯函数全测**：slug / hash / base64 / katex / tags（69 个用例）
- **UI / 网络 / Chrome API 不测**：成本太高，靠端到端手测
- vitest 用 linkedom 模拟 Document，不需要 jsdom
- typecheck / test / build 三个命令并列在 CI，全绿才能 release

### 6.3 双层保险防误操作
- 本地 `~/.npmrc` 用阿里内网装得快
- 但 lockfile URL 必须是公网（CI 才能跑）
- workflow 加 grep 守卫：push 含内网 URL 的 lockfile 直接失败

### 6.4 错误处理一致性
- `src/lib/util/error.ts` 统一 `describeError(err)`，把 message + stack 一起返回
- 跨上下文（content / SW / popup）边界处全部用它，调试时 popup 红色卡片直接显示完整堆栈

### 6.5 配置最小化
- 只有 GitHub `owner` / `repo` / `branch` / `token` 四个字段
- 国际化偏好作为隐式第五字段（"auto" / "zh_CN" / "en"）
- 没有"通知开关"、"主题切换"、"高级模式"等开关地狱

---

## 7. 协作模式观察

### 7.1 用户的高效输入模式
- **不写 spec，让 AI 用对比表枚举选项**：很多决策是"我把 4 个选项摆出来 + 每个的利弊"，用户秒选
- **UI 反馈非常具体**：直接给数字（40×40 / padding 24px）和位置（顶部 / 左侧）
- **重要决策果断**：选名字、选翻译方案、选 LICENSE，都是几秒内拍板
- **怀疑直觉准**："样式炸了"、"i18n 没有英文"、"重复了"——这些观察都对

### 7.2 AI 的有效模式
- **先写 PLAN，再动工**：用 EnterPlanMode 强制做这一步，避免临时改方向
- **每个阶段独立可验证**：用户能持续 review，不会等到全做完才发现方向错
- **失败重试要快**：Edit 失败 / 命令报错时立刻重试，别花长篇大论解释
- **删 emoji / 改命名这种小事**：精确匹配字符串，不要用模糊正则
- **任何写文件操作**：先 Read，再 Edit / Write
- **commit message 写"为什么"，不只是"做了什么"**：未来 git blame 时有价值

### 7.3 反思
- 几次 npm install 卡住时，第一反应应该是"用户的 ~/.npmrc 怎么配的"，而不是"网络问题"
- 帮用户做 git 重写历史那种破坏性操作时，**显式确认**前再加一道关卡是值得的（"force push 之前会再问一次"）
- 翻译质量有提升空间："Owner / Repository / Branch / PAT" 第一版偷懒留了英文，应该一开始就翻

---

## 8. 项目当前状态（截至 2026-05-09）

```
仓库:           git@github.com:imshengli/Magpie.git
主分支:         main
最新 tag:       v0.6.0
版本号:         0.6.0
LICENSE:        MIT

源代码:         约 50 文件，约 4000 行 TypeScript
测试:           7 文件，116 个 vitest 单测全过
构建产物:       ~416KB SW (gzip 213KB) + ~40KB content script
依赖:           5 runtime + 9 dev（无新增 — LLM 用原生 fetch）
功能完成度:     MVP + 标签建议 + 中文翻译 + 进度条 + KaTeX + 三层兜底
                + onboarding 4 步引导 + i18n 中英双语
                + popup wizard（动态 3/4 步 + 撒花 + sticky 按钮）
                + options sidebar 布局（设置 / 引导 / 反馈三栏目 + hash 路由）
                + AI Boost：双 provider（OpenAI/Anthropic）+ 4 能力（tags /
                  summary / slug / formatMarkdown）+ 并发执行 + 静默 fallback
工程化:         GitHub Actions 自动发版 + Dependabot + lockfile 守卫 +
                CHANGELOG 自动生成 + 5 套文档体系（含 AI Boost）
```

## 9. 还没做的事

参考 `docs/ops/PRODUCTIZATION.md` 第 4-5 波：
- [#10] Web Store 5 张截图 + 文案
- [#11] 提交 Chrome Web Store
- [#12] Landing page (GitHub Pages)
- [#13] E2E 测试 (Playwright)
- [#14] Edge Add-ons 上架
- [#15] Firefox 适配 + 上架
- [#16] 错误追踪 / 反馈通道（隐私友好）

ROADMAP 里的功能候选（按 ROI 排）：
- 多仓库支持（按域名自动路由）
- 自定义 slug 输入框
- 防盗链图片 Referer 处理
- 历史记录（不太重要，GitHub commit 列表已经是完整历史）

---

## 10. 给未来的自己

如果你 6 个月后回到这个项目：

1. **第一站读 [ARCHITECTURE.md](../dev/ARCHITECTURE.md)**——系统架构和模块边界
2. **想加新功能查 [ROADMAP.md](../dev/ROADMAP.md)**——已规划过的功能
3. **想理解某段代码的历史决策查 [HISTORY.md](./HISTORY.md)**——按阶段的开发节点
4. **想推上架查 [PRODUCTIZATION.md](../ops/PRODUCTIZATION.md)**——剩余的产品化任务
5. **想重温为啥这么做查本文件**——决策、教训、协作模式

**永远别忘了的几条**：
- lockfile URL 必须公网可达
- `[hidden] { display: none !important; }` 是必装的保险栓
- linkedom 不实现 `.rows`，自定义 table 规则不能删
- `chrome.i18n` 被 UI 语言锁死，自实现的 i18n 才能让用户选语言
- 改 emoji / 文本时用精确字符串替换，不要用模糊正则压缩空格
- 任何 Edit / Write 之前先 Read

🦅
