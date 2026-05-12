# Magpie · 文档索引

按读者意图分组。**第一次接手项目** → 直接看 `dev/` 三件套；**只是用户** → 看 `user/`。

## 📖 user/ — 给最终用户看的

| 文件 | 用途 |
|---|---|
| [user/FRAGMENT_CAPTURE.md](./user/FRAGMENT_CAPTURE.md) | **拖拽选取使用指南**（v0.8+）—— 抓单条 tweet / 单图 / 一段引用 / 一个代码块 |
| [user/AI_ENHANCEMENTS.md](./user/AI_ENHANCEMENTS.md) | **AI 增强使用指南** —— 配置 LLM API、推荐模型、隐私说明、常见错误 |
| [user/IMAGE_HOSTING.md](./user/IMAGE_HOSTING.md) | **图床使用指南** —— 配置 S3/R2/OSS/COS、CORS 设置、常见错误 |
| [user/PRIVACY.md](./user/PRIVACY.md) | 隐私政策（中英双语） |

## 🛠 dev/ — 给开发者 / 接手者看的

| 文件 | 用途 |
|---|---|
| [dev/ARCHITECTURE.md](./dev/ARCHITECTURE.md) | 系统架构、数据流、模块职责、关键设计决策、踩坑记录 |
| [dev/DEVELOPMENT.md](./dev/DEVELOPMENT.md) | 本地开发、构建、测试、调试、Chrome 加载、发版 |
| [dev/ROADMAP.md](./dev/ROADMAP.md) | 已知技术问题、未来功能扩展点、性能优化机会 |

## 🎨 design/ — 设计文档（决策归档）

| 文件 | 用途 |
|---|---|
| [design/DESIGN.md](./design/DESIGN.md) | **设计系统** —— 颜色/字体/间距/组件 token 化，给 AI 复刻 Magpie 风格用 |
| [design/AI_ENHANCEMENTS_PLAN.md](./design/AI_ENHANCEMENTS_PLAN.md) | AI 增强能力的完整设计、模块结构、3 阶段任务分解、决策权衡 |
| [design/INTEGRATIONS_AND_HUB.md](./design/INTEGRATIONS_AND_HUB.md) | **思辨记录** —— Notion/Obsidian 集成 + 统一知识中枢命题的设计探讨（非实施计划）|

## 📚 history/ — 历史日志

| 文件 | 用途 |
|---|---|
| [history/HISTORY.md](./history/HISTORY.md) | 9 个 MVP 阶段 + v0.2-v0.6 的技术节点演进日志 |
| [history/JOURNAL.md](./history/JOURNAL.md) | **项目纪事** —— 从想法到产品的完整叙事 + 决策 + 踩坑 + 协作模式 |

## 🚀 ops/ — 运营 / 产品化

| 文件 | 用途 |
|---|---|
| [ops/PRODUCTIZATION.md](./ops/PRODUCTIZATION.md) | 产品化路线图 —— 上架 Web Store / 隐私政策 / i18n / 引导等 16 项任务 |

---

## 你想干啥？

- **第一次接手项目** → `dev/ARCHITECTURE.md` → `dev/DEVELOPMENT.md` → `dev/ROADMAP.md`
- **想加新功能** → 先翻 `dev/ROADMAP.md` 看是否已规划，再翻 `dev/ARCHITECTURE.md` 找扩展点
- **想推产品化** → `ops/PRODUCTIZATION.md`，按推进顺序一件件做
- **想理解某段代码为什么这么写** → `history/HISTORY.md` 找版本节点，或 `history/JOURNAL.md` 找叙事背景
- **想加新 UI / 让 AI 复刻 Magpie 风格** → `design/DESIGN.md`
- **想了解 AI 增强如何设计** → `design/AI_ENHANCEMENTS_PLAN.md`
- **想知道拖拽选取怎么用** → `user/FRAGMENT_CAPTURE.md`
- **想思考 Magpie 跟 Obsidian / Notion 怎么处 / 要不要做"统一知识中枢"** → `design/INTEGRATIONS_AND_HUB.md`（思辨记录，非实施计划）
- **想了解隐私 / 数据流向** → `user/PRIVACY.md`
