# Contributing to Magpie

谢谢你愿意贡献 Magpie！欢迎 PR、Issue、想法、批评。

## 开始

1. 先看 [docs/dev/ARCHITECTURE.md](./docs/dev/ARCHITECTURE.md) 了解整体设计
2. 再看 [docs/dev/DEVELOPMENT.md](./docs/dev/DEVELOPMENT.md) 配开发环境
3. 想做的事？翻 [docs/dev/ROADMAP.md](./docs/dev/ROADMAP.md) 或 [docs/ops/PRODUCTIZATION.md](./docs/ops/PRODUCTIZATION.md) 看是否已规划

## 开发流程

```bash
# 1. fork + clone
git clone git@github.com:YOUR_USERNAME/Magpie.git
cd Magpie

# 2. 装依赖
npm install

# 3. 起开发分支
git checkout -b feat/your-feature

# 4. 写代码 + 写测试
# 5. 验证三连
npm run typecheck
npm test
npm run build

# 6. 提交
git commit -m "feat: 加 XX 功能"
git push origin feat/your-feature

# 7. 在 GitHub 开 PR
```

## Commit 规范

用 [Conventional Commits](https://www.conventionalcommits.org/) 风格：

| 类型 | 用途 | 示例 |
|---|---|---|
| `feat:` | 新功能 | `feat: add history list to popup` |
| `fix:` | 修 bug | `fix: progress bar stuck after success` |
| `refactor:` | 重构（不影响行为） | `refactor: split pipeline.ts` |
| `docs:` | 文档 | `docs: update ARCHITECTURE` |
| `test:` | 测试 | `test: add e2e for save flow` |
| `chore:` | 杂项 | `chore: bump deps` |
| `ci:` | CI/构建 | `ci: add release workflow` |

## 代码规范

- TypeScript strict 模式（含 `noUncheckedIndexedAccess`）
- 单文件 ≤ 200 行，单函数 ≤ 20 行（详见 ARCHITECTURE.md）
- 默认不写注释；只在 *为什么* 不明显时加（不要解释 *做什么*）
- 命名要清晰：宁愿长一点，不要省字母

## 测试要求

- 纯函数必须有单测（`tests/unit/*.test.ts`）
- UI / Chrome API / 网络交互不强求单测，但要在 PR 描述里列**手动验证步骤**
- CI 跑 `npm run typecheck && npm test && npm run build`，全绿才能 merge

## 讨论 / 提问

- Bug / 建议 / 功能投票 → [magpie.featurebase.app](https://magpie.featurebase.app)
- 公开 Roadmap → [magpie.featurebase.app/roadmap](https://magpie.featurebase.app/roadmap)
- 隐私相关 → shengli0218@gmail.com

## 行为准则

参与本项目即表示你接受 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。

一句话：**对人友好，对事认真**。
