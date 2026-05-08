# Changelog

All notable changes to **Magpie 🐦** will be documented in this file.

格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

> 后续版本由 `npm run changelog` 从 [Conventional Commits](https://www.conventionalcommits.org/zh-hans/) 自动追加；只收 `feat:` / `fix:` / `perf:` 类型，内部 `chore:` / `docs:` / `refactor:` 不入此表。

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
