# Magpie 🐦

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Release](https://github.com/imshengli/Magpie/actions/workflows/release.yml/badge.svg)](https://github.com/imshengli/Magpie/actions/workflows/release.yml)
[![Privacy](https://img.shields.io/badge/privacy-zero%20telemetry-success)](./docs/PRIVACY.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](./CONTRIBUTING.md)

> 像喜鹊一样，把网上闪光的好东西叼回你的 GitHub 知识库。

Chrome MV3 扩展：一键把当前网页文章转换为 Markdown 并提交到 GitHub 知识库仓库。

## 功能

- **正文提取**：基于 Mozilla Readability，三层兜底
- **图片本地化**：所有图片下载、SHA-256 命名、相对路径引用
- **Markdown 转换**：turndown + GFM（表格 / 删除线 / 任务列表）+ KaTeX 公式 + 自定义代码块
- **GitHub 上传**：Git Data API 多文件原子提交，目录冲突自动 -2/-3 后缀
- **frontmatter 元数据**：title / source_url / captured_at / author / excerpt / tags
- **标签自动建议**：从页面 meta / OpenGraph / JSON-LD / 站点映射提取，可编辑
- **中文标题翻译**：Chrome 内置 Translator API（本地 Gemini Nano，免费、私密）

## 快速开始

```bash
npm install
npm run build      # 输出到 dist/
```

然后 `chrome://extensions` → 开发者模式 → 加载已解压 → 选 `dist/`。

详见 [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md)。

## 隐私

Magpie 不收集任何遥测、不向任何第三方传数据。token 和配置只存你本机，文章只传到你自己的 GitHub 仓库。

详见 [PRIVACY.md](./docs/PRIVACY.md)。

## 文档

| 文件 | 用途 |
|---|---|
| [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) | 系统架构、数据流、模块职责、关键决策 |
| [docs/DEVELOPMENT.md](./docs/DEVELOPMENT.md) | 本地开发、构建、测试、调试 |
| [docs/HISTORY.md](./docs/HISTORY.md) | 9 个开发阶段 + 增强版本演进日志 |
| [docs/ROADMAP.md](./docs/ROADMAP.md) | 已知问题、未来功能扩展点 |
| [docs/PRODUCTIZATION.md](./docs/PRODUCTIZATION.md) | 产品化路线图（上架 Web Store / i18n / 引导等） |
| [docs/PRIVACY.md](./docs/PRIVACY.md) | 隐私政策（中英双语） |

## 贡献

欢迎 PR / Issue / 想法！请先看 [CONTRIBUTING.md](./CONTRIBUTING.md)。
参与本项目即表示你接受 [行为准则](./CODE_OF_CONDUCT.md)。

## 技术栈

TypeScript + Vite + `@crxjs/vite-plugin` ／ `@mozilla/readability` ／ `turndown` + `linkedom` ／ `pinyin-pro` ／ Chrome 内置 Translator API

## License

[MIT](./LICENSE) © 2026 imshengli
