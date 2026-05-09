# 开发指南

## 环境要求

- Node.js ≥ 18
- npm（也可以 pnpm，但 lockfile 是 npm 格式）
- Chrome ≥ 138（Translator API 需要；MV3 需要 ≥ 109）

## 一次性安装

```bash
cd /Users/shengli/work/ai/magpie
npm install
```

> 你的 `~/.npmrc` 配的什么 registry 就用什么（比如阿里内网 `registry.anpm.alibaba-inc.com` 装得快）。**只读不改 lockfile** 的话怎么搞都行：日常 `npm install` 重装、`npm ci` 都按你 `~/.npmrc` 走。

### ⚠️ 改依赖时必须用公网 registry

GitHub Actions 不能访问阿里内网，**lockfile 里的 `resolved` URL 必须是公网的**，否则 CI 会失败。

只在以下场景需要注意：
- `npm install <new-pkg>` 加新依赖
- `npm install <pkg>@latest` 升级某依赖
- `npm update` 升级所有
- `rm -rf node_modules package-lock.json && npm install` 彻底重装

**正确姿势** —— 改依赖时强制走公网：

```bash
npm install --registry=https://registry.npmjs.org/ <pkg>
```

或者一次性切默认：
```bash
npm config set registry https://registry.npmjs.org/   # 临时切公网
npm install <pkg>
npm config set registry https://registry.anpm.alibaba-inc.com   # 切回内网
```

**CI 自动检查**：workflow 里有 `Verify lockfile uses public registry` 一步，push 含 `anpm.alibaba` / `npm.taobao` / `cnpmjs.org` / `registry.npmmirror` 的 lockfile 时直接失败并打印修复命令，不会污染 release。

## 常用命令

| 命令 | 用途 |
|---|---|
| `npm run dev` | Vite 开发模式（HMR），但 MV3 content script 改了仍要 reload extension |
| `npm run build` | 生产构建到 `dist/` |
| `npm run typecheck` | `tsc --noEmit` 严格类型检查 |
| `npm test` | vitest run（单测，~400ms） |
| `npm run test:watch` | vitest watch 模式 |
| `npm run preview` | Vite preview 服务（用得不多） |

## 加载到 Chrome

1. 跑 `npm run build`
2. 打开 `chrome://extensions`
3. 右上角开启 **开发者模式**
4. 点 **加载已解压的扩展程序** → 选 `dist/`

**改完代码后**：
- 改了 background / content：必须在 `chrome://extensions` 点扩展卡的圆形 🔄 重新加载
- 改了 content script：还要刷新已打开的旧标签页（content 才会注入新版本）
- 改了 popup / options：直接关掉重开就行

## 调试

### 三个独立的 console

| 想调什么 | 在哪看 |
|---|---|
| **Service Worker（背景脚本）** | `chrome://extensions` → Magpie → 点 "Service Worker" 链接 |
| **Content Script** | 在被注入的页面打开 DevTools → Console，过滤 `[Magpie]` |
| **Popup** | 右键 popup → 检查（弹独立 DevTools 窗口） |
| **Options** | options 页打开 DevTools |

### 常见调试场景

**保存失败 / GitHub 报错**：
- 看 SW console 里的 `[Magpie] saveLastCapture failed:` 完整 stack
- 错误经过 `describeGitHubError`（client.ts），401/403/404 映射成中文

**提取空白 / Readability 失败**：
- 看 content script console（不是 SW console）
- 会有 `[Magpie] Readability failed, using plain-text fallback:` 提示
- 第三层兜底走 `<main>` / `<article>` / `<body>` textContent

**进度条不动 / 卡死**：
- popup 必须开着 SW 才存活
- 长任务（多图片）保持 popup 开着

**翻译不工作**：
- popup console 看 `[Magpie] Translator API: zh→en pair unavailable on this Chrome`
- `chrome://version` 检查版本 ≥ 138
- 首次会下载约 25MB 模型，等 30s

## 测试约定

- 测试文件放 `tests/unit/`，文件名 `*.test.ts`
- 测试**纯函数**：slug / hash / base64 / katex / tags
- 不测试 chrome API / UI / 网络（成本大，端到端手动覆盖）
- `linkedom.parseHTML(...)` 在 vitest 里能跑，用来模拟 Document

## TypeScript 配置要点

`tsconfig.json` 里两个比较"严"的开关：

| 开关 | 影响 |
|---|---|
| `noUncheckedIndexedAccess` | `arr[0]` 类型变成 `T \| undefined`，必须显式判空 |
| `verbatimModuleSyntax` | 类型 import 必须用 `import type`，否则 build 时被 tree-shake 失败 |

新增文件如果是**纯类型**模块（如 `.d.ts`），不用加 `import type` 也可以。

## 第三方依赖增减

| 包 | 用途 | 在哪用 |
|---|---|---|
| `@mozilla/readability` | 正文提取 | content/extract.ts |
| `turndown` + `turndown-plugin-gfm` | HTML→MD | lib/convert/turndown.ts |
| `linkedom` | SW 内 DOM 垫片 | lib/convert/turndown.ts |
| `pinyin-pro` | 中文转拼音兜底 | lib/slug/pinyin.ts |
| `@crxjs/vite-plugin` | MV3 打包 | vite.config.ts |
| `vitest` | 单测 | tests/ |

加新依赖记得：
1. `npm install <pkg>` 或 `npm install -D <pkg>`
2. 跑一次 `npm run build` 确认 SW bundle 体积没爆炸（`dist/assets/index.ts-*.js`）
3. 跑一次 `npm test` 确认没破坏现有测试

## 发版

打 tag 自动跑 GitHub Actions，构建 + 测试 + 打包 zip + 创建 release。

```bash
# 1. 改 package.json 的 "version" 字段，比如 0.3.0 → 0.3.1

# 2. 更新 CHANGELOG（自动从 conventional commits 生成）
npm run changelog
#    手动检查 / 微调 CHANGELOG.md，必要时补一些 chore/docs 不会被自动收录的亮点

# 3. commit + push
git add package.json CHANGELOG.md
git commit -m "chore: bump version to 0.3.1"
git push

# 4. 打 tag 并推送
git tag v0.3.1
git push --tags
```

**关于 CHANGELOG**：
- `npm run changelog` 增量追加自上次 tag 以来的 commit
- `npm run changelog:all` 全量重新生成（首次或大修历史用，会覆盖现有内容）
- 默认只收 `feat:` / `fix:` / `perf:`，`chore:` / `docs:` / `refactor:` 不入表
- 用户重要的内部改进（比如重构带性能提升）建议直接用 `feat:` 或 `perf:` 前缀，让它入表

push tag 后 1-2 分钟，去 https://github.com/imshengli/Magpie/releases 能看到新 release，附带 `magpie-v0.3.1.zip`。

**Workflow 流程**（`.github/workflows/release.yml`）：

```
checkout → setup node 20 → npm ci → typecheck → test → build
        → cp -r dist artifacts/magpie → zip → 创建 GitHub release
```

任一步失败都会终止，不会发坏 release。release notes 由 GitHub 根据上次 tag 后的 commits 自动生成。

**版本号约定**：semver `MAJOR.MINOR.PATCH`
- MAJOR：破坏性改动
- MINOR：新功能（如 v0.3 加翻译）
- PATCH：修 bug，无新功能

## Git workflow

仓库：`git@github.com:imshengli/Magpie.git`，主分支 `main`。

每完成一块功能 commit 一次，commit message 用 conventional 风格：

```
feat: 加历史记录功能
fix: 修进度条不消失
refactor: 拆分 pipeline.ts
docs: 更新 ARCHITECTURE
chore: bump version to 0.3.1
```

后续要正式分发就走发版流程，否则 push 到 main 就行。
