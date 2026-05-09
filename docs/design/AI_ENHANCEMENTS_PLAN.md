# Magpie · LLM 增强能力实施计划

> 状态：✅ **已交付到 v0.6.0**（4 能力 + 双 provider + 并发 + UI）。  
> 最后更新：2026-05-09  
> 用户文档见 [AI_ENHANCEMENTS.md](../user/AI_ENHANCEMENTS.md)，本文保留作为设计 + 决策的归档。

## 实际交付与原计划差异

- **3 阶段被合并为一次发布（v0.6.0）**：原计划 v0.6 仅做 tags（MVP），v0.7 加 summary，v0.8 加 slug + formatMarkdown。实际功能联调后体验良好，用户决定一次性 ship 全部 4 个能力
- **新增"AI 步骤"作为独立 wizard 阶段**：popup 从 3 步动态变成 4 步（提取 / AI 增强 / 上传 / 结果），AI 跑完回 extract done 让用户 review/edit tags 再 [确认上传] / [重新处理]
- **enhanceLastCapture 改为 Promise.all 并发**：4 个 LLM 调用从串行改并发，延迟从 sum(N) → max(N)，约省 50-70%；副作用：slug/tags 不再读 LLM summary 输出（读 article.excerpt / markdown 等不可变输入），质量微降但可接受

## 1. 目标

让用户在 options 里配置自己的大模型 API（OpenAI 兼容协议 + Anthropic 双轨），用 LLM 增强 4 个能力，每个能力独立开关、调用失败静默 fallback：

| 能力 | 输入 | 输出 | 集成时机 |
|---|---|---|---|
| **tags** 提取 | 标题 + 正文前 N 字 | 3-6 个 tags（覆盖 meta 提取） | capture 完成后 |
| **summary** 摘要 | 标题 + 正文前 N 字 | 1-2 句话写入 frontmatter `excerpt` | capture 完成后 |
| **slug** 命名 | 标题 + summary | kebab-case 英文 slug（替代 pinyin/translator） | save 阶段 |
| **formatMarkdown** 整理 | 原 markdown | 修复表格/列表/空白的 markdown | capture 完成后 |

原计划**分 3 阶段交付**（最终合并为单一 v0.6.0 发布，见上）：

- ✅ **阶段 1（MVP）**：tags 能力 + 基础设施（双 provider 客户端 / 设置 UI / 调用闭环 / fallback / 进度反馈 / i18n）
- ✅ **阶段 2**：summary（复用基础设施）
- ✅ **阶段 3**：slug + formatMarkdown

## 2. 数据模型

### 2.1 `types/settings.ts` 扩展

```ts
export type LLMProvider = 'openai' | 'anthropic';

export interface LLMSettings {
  enabled: boolean;
  provider: LLMProvider;
  baseUrl: string;          // OpenAI: 默认 https://api.openai.com/v1
                            // Anthropic: 默认 https://api.anthropic.com
  apiKey: string;
  model: string;            // gpt-4o-mini / deepseek-chat / claude-haiku-4-5 ...
  timeoutMs: number;        // 默认 30000
  features: {
    tags: boolean;
    summary: boolean;       // 阶段 2 启用
    slug: boolean;          // 阶段 3 启用
    formatMarkdown: boolean;// 阶段 3 启用
  };
}

export const EMPTY_LLM_SETTINGS: LLMSettings = {
  enabled: false,
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  timeoutMs: 30000,
  features: { tags: false, summary: false, slug: false, formatMarkdown: false },
};

export interface Settings {
  // existing
  owner: string;
  repo: string;
  branch: string;
  token: string;
  // new
  llm?: LLMSettings;        // optional → 老用户兼容
}

export function isLLMEnabled(s: Settings): boolean {
  return !!s.llm && s.llm.enabled && !!s.llm.apiKey && !!s.llm.model;
}
```

存储在 `chrome.storage.local.settings.llm` 子节点，复用现有 `getSettings`/`saveSettings`，无需新 storage key。

### 2.2 隐私边界

- API key 与 GitHub token 同等处理：仅存 `chrome.storage.local`，永不向 Magpie 仓库或任何第三方发送
- 调用直达用户配置的 endpoint（OpenAI/Anthropic/自部署），扩展自身无后端
- 文档（PRIVACY.md + 设置页提示）明确："启用 AI 增强后，文章标题与摘要会发送到你配置的 LLM provider"

## 3. 模块结构

新增 `src/lib/llm/` 目录：

```
src/lib/llm/
├── types.ts            # 共享接口：LLMClient, LLMRequest, LLMResponse
├── client-openai.ts    # OpenAI 兼容 chat completions 实现
├── client-anthropic.ts # Anthropic Messages API 实现
├── client.ts           # createClient(settings) 工厂，按 provider 路由
├── prompts.ts          # 4 个任务的 prompt 模板（中英双语）
├── parsers.ts          # 输出解析与 sanitize（tags JSON、slug 字符过滤等）
├── enhance.ts          # 高层 API：enhanceTags / enhanceSummary / enhanceSlug / enhanceMarkdown
└── __tests__/          # mock fetch 单测
```

### 3.1 统一接口

```ts
// types.ts
export interface LLMClient {
  complete(req: LLMRequest): Promise<string>;
  ping(): Promise<{ ok: true; modelEcho: string } | { ok: false; error: string }>;
}

export interface LLMRequest {
  system: string;
  user: string;
  maxTokens?: number;
  temperature?: number;     // tags/slug 用 0，summary/format 用 0.3
}
```

### 3.2 enhance.ts 高层封装

```ts
export async function enhanceTags(
  article: ExtractedArticle,
  settings: Settings,
): Promise<{ ok: true; tags: string[] } | { ok: false; reason: string }>;
```

每个 enhance 函数：
1. 检查 `isLLMEnabled(settings)` 且对应 feature 开关为 true
2. 不满足 → 返回 `{ ok: false, reason: 'disabled' }`，调用方 fallback 到现有路径
3. 满足 → 调用 client，超时/错误 → 返回 `{ ok: false, reason }`，**不抛异常**
4. 成功 → 返回结果

## 4. Pipeline 集成点

### 4.1 Capture 阶段（`background/pipeline.ts: processArticle()`）

在现有 `markdown` 转换完成、`buildFrontmatter` 之前插入 LLM 调用块：

```ts
// 已有：
const markdown = documentToMarkdown(doc);

// 阶段 3 在此插入 formatMarkdown:
let finalMarkdown = markdown;
if (llmSettings.features.formatMarkdown) {
  reportProgress('llm_format_md');
  const r = await enhanceMarkdown(markdown, settings);
  if (r.ok) finalMarkdown = r.markdown;
}

// 阶段 2 在此插入 summary:
let finalExcerpt = article.excerpt;
if (llmSettings.features.summary) {
  reportProgress('llm_summary');
  const r = await enhanceSummary(article, finalMarkdown, settings);
  if (r.ok) finalExcerpt = r.summary;
}

// 阶段 1 在此插入 tags:
let finalTags = article.suggestedTags;
if (llmSettings.features.tags) {
  reportProgress('llm_tags');
  const r = await enhanceTags(article, settings);
  if (r.ok) finalTags = r.tags;
}
```

### 4.2 Save 阶段（`saveLastCapture()`）

现有 `slugTitle` 由 popup 在点保存时计算（hasChinese + Translator）。阶段 3 新增：popup 在调用 LLM 命名 slug 时优先使用 LLM 结果。

```ts
// popup.ts saveBtn handler:
let slugTitle: string | undefined;
if (llmSettings?.features.slug) {
  reportProgress('llm_slug');
  const r = await enhanceSlug(lastArticle, finalSummary, settings);
  if (r.ok) slugTitle = r.slug;
}
if (!slugTitle && hasChinese(lastArticle.title) && isTranslatorAvailable()) {
  slugTitle = await translateChineseToEnglish(lastArticle.title);
}
```

LLM slug → Chrome Translator → pinyin 三段 fallback。

### 4.3 进度阶段扩展

`messaging/types.ts` 新增 ProgressStage：

- `'llm_tags'`（阶段 1）
- `'llm_summary'`（阶段 2）
- `'llm_slug'`、`'llm_format_md'`（阶段 3）

popup wizard 的 `STAGE_TO_STEP` 映射：

- `llm_tags`/`llm_summary`/`llm_format_md` → `extract` 步骤的进度提示
- `llm_slug` → `upload` 步骤的进度提示

## 5. UI 改动

### 5.1 sidebar 新增导航项

`options.html` 在 Settings 之后插入（不放最上面，避免老用户误以为变了）：

```html
<a href="#/ai" class="nav-item" data-route="ai">
  <span class="nav-item__icon">🤖</span>
  <span class="nav-item__label" data-i18n="nav_ai">AI 增强</span>
</a>
```

`options.ts` 路由白名单加 `'ai'`，渲染 `data-view="ai"` 的 view。

### 5.2 AI 增强 view 表单（阶段 1 完整版）

```
┌─────────────────────────────────┐
│ AI 增强                         │
│ ─────────────────────────────── │
│                                 │
│ ☐ 启用 AI 增强（总开关）        │
│                                 │
│ Provider                        │
│ ( ) OpenAI 兼容                 │
│ ( ) Anthropic                   │
│                                 │
│ Base URL                        │
│ [ https://api.openai.com/v1   ] │
│                                 │
│ API Key                         │
│ [ sk-...                      ] │
│                                 │
│ Model                           │
│ [ gpt-4o-mini                 ] │
│                                 │
│ 超时（毫秒）                    │
│ [ 30000                       ] │
│                                 │
│ ── 启用功能 ──                  │
│ ☐ 自动提取 tags                 │
│ ☐ 自动生成摘要 (即将推出)       │
│ ☐ 优化文章 slug (即将推出)      │
│ ☐ 整理 markdown 格式 (即将推出) │
│                                 │
│ [ 保存 ] [ 测试连接 ] [ 清空 ]  │
│                                 │
│ 隐私提示：你的内容会发送到上方   │
│ 配置的 LLM 服务，Magpie 自身    │
│ 没有后端、不会留存任何数据。    │
└─────────────────────────────────┘
```

阶段 2/3 把"即将推出"标签移除即可。

### 5.3 Provider 切换的预设值

切换 provider 时自动填默认 baseUrl 和模型推荐：

- OpenAI 兼容：`https://api.openai.com/v1` + `gpt-4o-mini`（提示框提供常用 baseUrl 列表：DeepSeek `https://api.deepseek.com/v1`、Kimi、SiliconFlow 等）
- Anthropic：`https://api.anthropic.com` + `claude-haiku-4-5`

### 5.4 测试连接按钮

发送一个最小 ping 请求（"Reply with the single word OK"），收到回复 → 显示 `✓ 已连通：modelName 响应正常`。失败显示具体错误（401/超时/CORS 等）。

## 6. Prompts（阶段 1：tags）

### 6.1 系统约束

- 中英双语 prompt：根据 `getPreferredLang()` 选择
- 严格输出格式：tags 用 JSON array，slug 用单行字符串
- 示例驱动：每个 prompt 给 1-2 个 few-shot 例子
- 失败兜底：parser 抛错时静默 fallback

### 6.2 tags prompt（中文版）

```
SYSTEM:
你是一个内容标签提取助手。给定文章标题和正文片段，输出 3-6 个标签，
覆盖主题、技术栈、领域、人物等。要求：
- 单个标签长度 ≤ 12 字符
- 优先使用中文（除非术语本身是英文，如 "React"、"LLM"）
- 不要输出 "文章"、"教程"、"分享" 等无信息量的元标签
- 严格输出 JSON 数组，不要任何额外文字

USER:
标题：{title}
正文（前 2000 字）：{excerpt}

输出示例：["LLM", "Anthropic", "Claude", "API 设计", "上下文工程"]
```

英文版逻辑相同，prompt 与示例对应替换。

### 6.3 输出解析（`parsers.ts`）

```ts
export function parseTagsResponse(raw: string): string[] {
  // 1. 找 JSON 数组（兼容代码块包裹 ```json ... ```）
  const json = extractJsonArray(raw);
  if (!json) throw new Error('no json array');
  const arr = JSON.parse(json);
  if (!Array.isArray(arr)) throw new Error('not an array');
  return arr
    .filter((x): x is string => typeof x === 'string')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 40)
    .slice(0, 8);
}
```

## 7. 错误处理 / 成本 / 性能

| 风险 | 应对 |
|---|---|
| LLM 输出不符合 JSON 规格 | parser try/catch + fallback 到 meta tags |
| 网络超时（默认 30s） | AbortController + 超时即 fallback |
| 401/403/429 | 错误文案区分（key 错 / 配额满 / 限流），写入 console，UI 不阻塞 |
| 大文章成本高 | 文章前 N 字截断（tags 用 2000 字、summary 用 3000 字、formatMarkdown 用整篇但加最大 8000 字硬上限） |
| 用户配错 baseUrl/model | 测试连接按钮快速反馈 |
| CORS（自部署 Ollama） | 文档说明：自部署需在 `manifest host_permissions` 之外通过 `fetch` 直连，需服务端配 CORS |

## 8. i18n keys（阶段 1 新增）

```
nav_ai: "AI 增强" / "AI Boost"

ai_enable: "启用 AI 增强"
ai_provider: "Provider"
ai_provider_openai: "OpenAI 兼容"
ai_provider_anthropic: "Anthropic"
ai_base_url / ai_api_key / ai_model / ai_timeout: 字段标签
ai_features_section: "启用功能"
ai_feature_tags: "自动提取 tags"
ai_feature_summary: "自动生成摘要"
ai_feature_slug: "优化文章 slug"
ai_feature_format_md: "整理 markdown 格式"
ai_coming_soon: "（即将推出）"

btn_test_llm: "测试连接"
ai_test_ok: "已连通：$MODEL$ 响应正常"
ai_test_fail_auth: "认证失败：API Key 无效"
ai_test_fail_timeout: "连接超时"
ai_test_fail_other: "测试失败：$ERR$"

ai_privacy_notice: "你的文章标题与摘要会发送到上方配置的 LLM 服务。Magpie 自身没有后端，不留存任何数据。"

prog_llm_tags: "AI 提取 tags"
prog_llm_summary / prog_llm_slug / prog_llm_format_md
```

## 9. 任务分解

### 阶段 1（MVP，~3 天）

**1.1 基础设施**

- [ ] `types/settings.ts`：扩展 `LLMSettings` + `isLLMEnabled`
- [ ] `lib/llm/types.ts`：定义 `LLMClient` 接口
- [ ] `lib/llm/client-openai.ts`：实现（chat completions）
- [ ] `lib/llm/client-anthropic.ts`：实现（messages）
- [ ] `lib/llm/client.ts`：`createClient(settings)` 工厂
- [ ] `lib/llm/prompts.ts`：tags prompt（中英）
- [ ] `lib/llm/parsers.ts`：`parseTagsResponse`
- [ ] `lib/llm/enhance.ts`：`enhanceTags`
- [ ] 单测：mock fetch，覆盖 4 类响应（成功 / 401 / 超时 / 格式错）

**1.2 设置 UI**

- [ ] `options.html`：sidebar 加 nav-item，加 `data-view="ai"` 表单
- [ ] `options.css`：复用现有 form 样式，必要的微调
- [ ] `options.ts`：路由白名单加 `ai`，新增 AI 表单 read/save/clear/testConnection 处理
- [ ] i18n keys（中英）

**1.3 Pipeline 集成**

- [ ] `messaging/types.ts`：加 `'llm_tags'` ProgressStage
- [ ] `background/pipeline.ts`：在 `processArticle` 加 tags 调用块
- [ ] `popup.ts`：`STAGE_LABEL` 加 `prog_llm_tags`，`STAGE_TO_STEP` 映射到 extract

**1.4 文档**

- [ ] `docs/AI_ENHANCEMENTS.md`：用户文档（如何配置、如何选模型、隐私说明、常见错误）
- [ ] `PRIVACY.md`：补一段 "如启用 AI 增强..."
- [ ] README：feature 表加一行

**1.5 验证**

- [ ] 在 Chrome 实地走完：未配置 → 自动 fallback、配置后 → tags 替换为 LLM 输出、key 错 → 友好错误
- [ ] tag 一个 bug 单（如有）

**预计提交：3-4 个 commit + 1 个 release（v0.6.0）**

### 阶段 2（summary，~1 天）

- [ ] `lib/llm/prompts.ts`：summary prompt + few-shot
- [ ] `lib/llm/enhance.ts`：`enhanceSummary`
- [ ] `pipeline.ts`：summary 调用块（在 tags 之前）
- [ ] `messaging/types.ts`：`'llm_summary'`
- [ ] `options`：解锁 summary 开关
- [ ] i18n
- [ ] 文档更新
- 发版 v0.7.0

### 阶段 3（slug + formatMarkdown，~1-2 天）

- [ ] slug：prompt + parser（kebab-case 字符过滤）+ enhance + popup 集成 + 三段 fallback
- [ ] formatMarkdown：prompt（强调"不增删内容"）+ enhance + 大小限制 + pipeline 集成
- [ ] popup 进度文案
- [ ] options：解锁两个开关
- [ ] i18n + 文档
- 发版 v0.8.0

## 10. 决策与权衡

| 决策 | 选项 | 选择理由 |
|---|---|---|
| MVP 范围 | 4 个一次出 / 仅 tags | **仅 tags**：用户已确认，最小闭环更安全，先验证整套架构 |
| Provider 数 | 仅 OpenAI 兼容 / 双轨 | **双轨**：用户已确认，多写一份 client 工作量可控，覆盖最广 |
| API key 存储 | settings.json / 单独 keychain | **复用 settings**：跟 GitHub token 同等待遇一致 |
| 调用位置 | popup 直调 / background 中转 | **background 中转**：popup 关闭后调用不中断，进度统一走 PROGRESS message |
| Fallback 策略 | 失败抛错 / 静默 fallback | **静默**：LLM 是增强不是必需，失败时悄悄降级 |
| Prompt 语言 | 中文 / 英文 / 跟随 UI | **跟随 UI（getPreferredLang）**：尊重用户偏好 |
| 文章截断 | 整篇 / 截前 N 字 | **截前 N 字**：tags/summary 不需要全文，省 token |

## 11. 风险

1. **CORS**：自部署 Ollama 等服务需要服务端配 CORS。manifest 已有 `<all_urls>` host_permissions，扩展端能发请求，但目标服务返回 CORS 头是关键 → 文档需写明
2. **API key 泄露面**：扩展若被恶意 content script 注入读 storage？检查：`chrome.storage.local` 默认只能扩展自身访问，content script 通过 `chrome.runtime.sendMessage` 间接访问，已隔离
3. **成本失控**：用户开了 formatMarkdown 自动跑大文章 → 加 max-tokens 硬上限 + 每次调用前在 popup 用进度文案告知 "AI 整理 markdown 中（耗时较长）..."
4. **Anthropic API 浏览器调用**：Anthropic 历史上对浏览器直连不友好（需 `anthropic-dangerous-direct-browser-access: true` 头）。需在 client-anthropic.ts 显式带这个 header
