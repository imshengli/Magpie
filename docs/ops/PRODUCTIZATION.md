# 产品化路线

> 把 Magpie 从「自用脚手架」推进到「正规对客产品」的待办清单。
> 一件一件做，做完一件勾掉一件。

---

## 状态总览

| # | 任务 | 优先级 | 工作量 | 状态 |
|---|---|---|---|---|
| 1 | 加 LICENSE 文件（MIT） | 🔴 必须 | 5 min | ✅ DONE (2026-05-08) |
| 2 | 写隐私政策 `docs/user/PRIVACY.md` | 🔴 必须 | 30 min | ✅ DONE (2026-05-08) |
| 3 | GitHub Issue / PR 模板 | 🔴 必须 | 30 min | ✅ DONE (2026-05-08) |
| 4 | CONTRIBUTING.md / CODE_OF_CONDUCT.md | 🟡 建议 | 30 min | ✅ DONE (2026-05-08) |
| 5 | CHANGELOG.md（自动生成） | 🟡 建议 | 1 h | ✅ DONE (2026-05-08) |
| 6 | 正经图标（128/48/16） | 🔴 必须 | 1-2 h | ✅ DONE (2026-05-08) |
| 7 | 首次使用引导（onboarding 页） | 🟡 建议 | 半天 | ✅ DONE (2026-05-08) |
| 8 | i18n 中英双语（chrome.i18n） | 🟡 建议 | 1 天 | ✅ DONE (2026-05-08) |
| 9 | README 升级（GIF 待补） | 🟡 建议 | 2 h | ✅ DONE (2026-05-08, GIF 推迟) |
| 10 | Chrome Web Store 5 张截图 + 文案 | 🔴 必须 | 半天 | ⏳ TODO |
| 11 | 提交 Chrome Web Store 审核 | 🔴 必须 | 半天 + 3-7 天等待 | ⏳ TODO |
| 12 | 简单 Landing page（GitHub Pages） | 🟢 锦上 | 半天 | ⏳ TODO |
| 13 | E2E 测试（Playwright） | 🟢 锦上 | 1 天 | ⏳ TODO |
| 14 | Edge Add-ons 上架 | 🟢 锦上 | 半天 | ⏳ TODO |
| 15 | Firefox 适配 + 上架 | 🟢 锦上 | 2-3 天 | ⏳ TODO |
| 16 | 错误追踪 / 反馈通道 | 🟢 锦上 | 1 天 | ⏳ TODO |

---

## 任务详情

### 1. 🔴 LICENSE 文件
**为什么**：没 license 严格意义上是 "all rights reserved"，别人不能用 / 改 / 分发。Chrome Web Store 也建议明确 license。

**做什么**：
- 项目根目录加 `LICENSE` 文件，内容用 **MIT**（最宽松、最常见）
- README 顶部加 license badge：`![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)`
- `package.json` 加 `"license": "MIT"`

**验收**：访问 https://github.com/imshengli/Magpie，仓库右侧能看到"MIT License"。

---

### 2. 🔴 隐私政策
**为什么**：Chrome Web Store **强制要求**有隐私政策 URL，没的话直接拒审。同时也是用户基本信任。

**做什么**：写 `docs/user/PRIVACY.md`，至少覆盖：
- 收集什么数据（**Magpie 实际啥都不收集**）
- 用户的 GitHub Token 存哪（**chrome.storage.local，仅本机**）
- 数据传哪去（**只传到用户自己配置的 GitHub 仓库**）
- 不向第三方出售 / 分享 / 分析
- 用户如何删除数据（卸载扩展即可）
- 联系方式

**验收**：可以通过公开 URL 访问，例如 `https://github.com/imshengli/Magpie/blob/main/docs/user/PRIVACY.md`。

---

### 3. 🔴 GitHub 模板（Issue / PR）
**为什么**：让用户报 bug / 提需求时知道要填什么，提升信号噪声比。

**做什么**：建 4 个文件
- `.github/ISSUE_TEMPLATE/bug_report.md` — 让用户填：版本 / 重现步骤 / 期望 / 截图
- `.github/ISSUE_TEMPLATE/feature_request.md` — 让用户填：场景 / 期望行为
- `.github/ISSUE_TEMPLATE/config.yml` — 加链接到讨论区 / FAQ
- `.github/PULL_REQUEST_TEMPLATE.md` — PR 检查清单

**验收**：在 GitHub 仓库点 "New Issue"，会看到模板选择器。

---

### 4. 🟡 CONTRIBUTING + 行为准则
**为什么**：如果将来有外部贡献者，给他们清晰的规则；显得项目正经。

**做什么**：
- `CONTRIBUTING.md` — 怎么开发、提 PR、commit 风格、测试要求
- `CODE_OF_CONDUCT.md` — 用 Contributor Covenant 标准模板

**验收**：GitHub 在仓库首页 "Insights" → "Community Standards" 显示这俩文件 ✓。

---

### 5. 🟡 CHANGELOG.md
**为什么**：每次 release 让用户清晰看到"这版改了啥"。

**做什么**：
- 加 `CHANGELOG.md`，按 [Keep a Changelog](https://keepachangelog.com/) 规范
- 配 `conventional-changelog-cli` 或 `release-please` 自动从 commit 生成
- workflow 在打 tag 时自动更新 + 提交

**验收**：每次 release 后 CHANGELOG 自动追加新版本章节。

---

### 6. 🔴 正经图标
**为什么**：现在用 Chrome 默认拼图块，看着像未发布的 demo；Web Store 提交也要 128×128 高清版。

**做什么**：
- 设计或生成一只**喜鹊**主题图标（带 markdown 元素更佳）
- 三档尺寸：16×16（toolbar）、48×48（管理页）、128×128（Web Store）
- 放到 `public/icons/`
- manifest 加 `icons` 字段

**做法选择**：
- Midjourney / DALL-E 生成 → Figma 微调
- 或找 Fiverr 设计师（约 $20-50）
- 或者我帮你 SVG 手画一个朴素版本

**验收**：toolbar 显示喜鹊图标，不再是拼图块。

---

### 7. 🟡 首次使用引导
**为什么**：现在装完用户一脸懵，直接打开 popup 看到"未配置"。流失率高。

**做什么**：
- `chrome.runtime.onInstalled` 监听首次安装事件，自动打开 `onboarding.html`
- 3 步可视化引导：
  1. **欢迎页** —— Magpie 是干啥的（带动画或 GIF）
  2. **GitHub 准备** —— 教用户建仓库 + 创建 fine-grained PAT，带截图
  3. **配置 + 抓示例** —— 一键测试连接 + 提示去保存第一篇文章
- options 页加"再看一次引导"按钮

**验收**：新用户装完 → 自动弹引导页 → 5 分钟内能成功保存第一篇。

---

### 8. 🟡 i18n 中英双语
**为什么**：国际用户多；当前中英文混排不专业。

**做什么**：
- 用 `chrome.i18n.getMessage()` 改造所有显示文案
- 建 `_locales/zh_CN/messages.json` 和 `_locales/en/messages.json`
- manifest 字段也用 `__MSG_xxx__` 国际化
- 浏览器语言自动切换

**验收**：把 Chrome 语言切英文 → popup / options 全英；切中文 → 全中文。

---

### 9. 🟡 README 升级 + Demo GIF
**为什么**：README 是仓库的门面，影响 star 数和初次印象。

**做什么**：
- 顶部加：
  - Demo GIF（推荐 [LICEcap](https://www.cockos.com/licecap/) 录屏 → GIF）
  - **"Install from Chrome Web Store"** 按钮（需要先上架）
  - badges：MIT / build status / version
- 功能 highlight 用截图配文
- 加 "为什么我做这个" 故事段（个人化能涨 star）
- 加 "Star History" 图表（[star-history.com](https://star-history.com)）

**验收**：陌生人 30 秒内能看懂这是干啥的、为啥用、怎么用。

---

### 10. 🔴 Chrome Web Store 资料
**为什么**：上架必备的配套资料，Web Store 提交时强制填。

**做什么**：
- **5 张截图**（1280×800 PNG）— 展示典型流程
  - 截图 1：popup 提取后的样子
  - 截图 2：编辑标签 + 预览 markdown
  - 截图 3：保存成功 → commit 链接
  - 截图 4：options 设置页 + 测试连接
  - 截图 5：在 GitHub 仓库看到的最终效果
- **promo image** 440×280 — Web Store 列表页用
- **介绍文案**（中英两版）：
  - 简介（≤ 132 字符）
  - 详细描述（含功能、典型用户、隐私承诺）
- **5 个权限的 justification**（每个一句话）

**验收**：所有素材准备齐，可以直接拖进 Web Store 提交表单。

---

### 11. 🔴 提交 Chrome Web Store
**为什么**：终极目标 —— 让任何人能"一键安装"。

**做什么**：
- 注册开发者账号（**$5 一次性费用**，需 Google Pay）
- 准备 zip：`magpie-v0.3.0.zip`（已有自动出包）
- 在 [Chrome Web Store Developer Console](https://chrome.google.com/webstore/devconsole) 提交
- 填资料 + 上传 zip + 上传截图 + 隐私政策 URL
- 提交审核（**3-7 个工作日**，期间可能被打回要求改）

**验收**：审核通过 → 任何人能从 Web Store 一键安装。

---

### 12. 🟢 简单 Landing page
**为什么**：单独的 web 页面比 README 更有"产品感"，便于分享传播。

**做什么**：
- 用 GitHub Pages 托管（zero cost）
- 一页式：hero（带 demo GIF）+ 功能 + 截图 + CTA（去 Web Store）
- 用 [Astro](https://astro.build/) 或 [Astro Starlight](https://starlight.astro.build/) 起手快

**验收**：访问 `https://imshengli.github.io/Magpie`（或绑定域名），有正经的产品落地页。

---

### 13. 🟢 E2E 测试
**为什么**：单测覆盖纯函数；UI / Chrome API / 真实 GitHub 交互目前全靠手测。Playwright 能跑真实 Chrome 模拟用户。

**做什么**：
- `tests/e2e/` 加 Playwright 测试
- 测黄金路径：装扩展 → 配置 → 提取 → 保存 → 验证 GitHub
- CI 加 e2e job（可选 mock GitHub）

**验收**：`npm run test:e2e` 跑通端到端流程；CI 自动执行。

---

### 14. 🟢 Edge Add-ons
**为什么**：Edge 用户群体不小，Chromium 内核可直接复用。

**做什么**：
- 注册 [Microsoft Partner Center](https://partner.microsoft.com/dashboard)（**免费**）
- 提交同一个 zip
- 审核通常 1-3 天

**验收**：Edge 商店搜得到 Magpie。

---

### 15. 🟢 Firefox 上架
**为什么**：覆盖 Firefox 用户。

**做什么**：
- Firefox 用 MV3 但有差异（`browser.*` 而非 `chrome.*`）
- 用 `webextension-polyfill` 桥接
- background SW 在 Firefox 还不完全等同 Chrome SW，要测
- 提交 [Mozilla Add-ons](https://addons.mozilla.org)，通常自动审核

**验收**：Firefox 商店搜得到 Magpie。

---

### 16. 🟢 错误追踪 / 反馈
**为什么**：用户量上来后，被动等 issue 慢；主动收错误能快速发现问题。

**做什么**（隐私友好方案）：
- 自部署 [GlitchTip](https://glitchtip.com)（开源 Sentry 替代）
- 用 `@sentry/browser` SDK 上报，**首次询问用户是否同意**
- 默认关闭，opt-in
- 隐私政策同步更新

**验收**：扩展崩溃时自动上报到自家 server，可定位问题。

---

## 推进顺序建议

按"投入小 / 回报大"分波次：

### 第 1 波（半天） —— 让仓库"显得专业"
- ✅ #1 LICENSE
- ✅ #2 隐私政策
- ✅ #3 Issue 模板
- ✅ #4 CONTRIBUTING + 行为准则

### 第 2 波（1-2 天） —— 让产品"看起来正经"
- ✅ #6 正经图标
- ✅ #5 CHANGELOG
- ✅ #9 README 升级 + Demo GIF

### 第 3 波（2-3 天） —— 让用户"用得顺"
- ✅ #7 首次使用引导
- ✅ #8 i18n 中英双语

### 第 4 波（1 周 + 等审核） —— 推上架
- ✅ #10 Web Store 资料
- ✅ #11 提交 Chrome Web Store
- ✅ #12 Landing page

### 第 5 波（看反馈） —— 完善
- ✅ #13 E2E
- ✅ #14 Edge Add-ons
- ✅ #15 Firefox
- ✅ #16 错误追踪

---

## 进度追踪

每完成一项：
1. 上方表格状态从 `⏳ TODO` 改 `✅ DONE`
2. 在 commit message 里 reference 任务编号（如 `feat: #6 add icon set`）
3. CHANGELOG.md 同步更新

完成所有 🔴 + 🟡 任务，Magpie 就算正式"对客产品"了 🦅
