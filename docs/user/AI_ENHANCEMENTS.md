# Magpie · AI 增强使用指南

> **AI 增强**让你接入自己的大模型 API，让 LLM 帮你做一些"机械提取"做不好的事情。  
> 本文是面向用户的使用手册。要看完整设计与路线图，去 [AI_ENHANCEMENTS_PLAN.md](../design/AI_ENHANCEMENTS_PLAN.md)。

## 它能做什么

| 能力 | 状态 | 替代了 / 增强了 |
|---|---|---|
| **自动提取 tags** | ✅ v0.6.0 | 替代页面 meta 提取，从全文内容生成更准确的标签 |
| **自动生成摘要** | ✅ v0.6.0 | 写入 frontmatter 的 `excerpt`，覆盖 Readability 抓的那一段 |
| **优化文章 slug** | ✅ v0.6.0 | 替代 pinyin / Chrome Translator，生成更语义化的英文 slug（三段 fallback：LLM → Translator → pinyin） |
| **整理 markdown 格式** | ✅ v0.6.0 | 修复表格断行、列表缩进、多余空白；输入 ≤ 8000 字硬上限避免大文章爆 token；输出长度 < 80% 输入则视为 LLM 过度压缩，自动 fallback |

每个能力都是**独立开关**——可以只开 tags、其他全关。

## 谁需要 / 谁可以跳过

**适合开**：
- 想要更精确、更符合你阅读偏好的标签（比如 "RAG 工程实践" 而不是页面 meta 里的 "AI"）
- 已经有 OpenAI / DeepSeek / Anthropic 等 API Key 在手
- 自部署了 Ollama 或 vLLM，想接入

**可以跳过**：
- 觉得现有的 meta tags 已经够用（v0.5 之前的所有用户都是这种状态）
- 不想给 LLM 调用付费
- 对隐私有顾虑且不想自部署

## 配置流程

1. 打开 Magpie 选项页（任意页面 → 点齿轮图标 / 右键扩展图标 → 选项）
2. 左边导航点 **🤖 AI 增强**
3. 勾选 **启用 AI 增强**
4. 选 **Provider**：
   - **OpenAI 兼容**（推荐多数情况）：覆盖 OpenAI、DeepSeek、Kimi、SiliconFlow、Ollama、OpenRouter、Doubao 等所有遵循 OpenAI Chat Completions 协议的服务
   - **Anthropic**：直连 Anthropic Messages API，使用 Claude 系列模型
5. 填 **Base URL** + **API Key** + **Model**（推荐配置见下表）
6. 在 "启用功能" 里勾选 **自动提取 tags**
7. 点 **测试连接**，看到绿色 ✓ 即可
8. 点 **保存**

下次抓取文章时，wizard 第 1 步（提取）会出现 "AI 提取 tags" 进度条，完成后 tags 列表就是 LLM 生成的。

## 推荐配置

| Provider | Base URL | Model | 备注 |
|---|---|---|---|
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 便宜稳定，tags 任务足够 |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | 中文友好，价格低 |
| Moonshot Kimi | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` | 国内速度快 |
| SiliconFlow | `https://api.siliconflow.cn/v1` | `Qwen/Qwen2.5-7B-Instruct` | 聚合了多家开源模型 |
| OpenRouter | `https://openrouter.ai/api/v1` | `meta-llama/llama-3.3-70b-instruct` | 一个 key 试遍多家 |
| 自部署 Ollama | `http://localhost:11434/v1` | `qwen2.5:7b` | 完全本地，零成本（**需要给 Ollama 配 CORS**，见下文） |
| Anthropic | `https://api.anthropic.com` | `claude-haiku-4-5` | 当前 Haiku 性价比高 |

## 隐私 & 安全

- **API Key 只存本地**：放在 `chrome.storage.local`，与 GitHub PAT 同等待遇。Magpie 没有任何后端、不会代理你的 key
- **请求直连**：你的浏览器直接 fetch 到上面 Base URL，没有中间人
- **发送的内容**：文章标题 + 截断后的摘要（tags 任务上限 2000 字）。不发送你的 GitHub token、不发送其他个人信息
- **可以随时关闭**：把总开关关掉，扩展就不会再发起任何 LLM 调用
- **完整隐私政策**见 [PRIVACY.md](./PRIVACY.md) 的 "AI Boost" 段落

## 常见问题

### 测试连接报"网络错误"，但其他网站都能访问

如果 Provider 是**自部署服务**（Ollama / vLLM 等），原因 99% 是 **CORS**：你的服务端没有允许浏览器扩展直接请求。

Ollama 的解决办法：

```bash
# 临时
OLLAMA_ORIGINS="*" ollama serve

# macOS 持久化
launchctl setenv OLLAMA_ORIGINS "*"
```

vLLM / Xinference 各自有对应的 CORS 配置项。

### 测试连接报"认证失败"

API Key 错了，或 Key 没有该 Model 的访问权限。换 Key 或换更便宜/通用的 Model 试试。

### 测试连接报"超时"

默认 30 秒。如果你用的是慢一点的服务（比如本地大模型 + CPU 推理），把"超时"字段调到 60000 或更大。

### tags 提取出来一直是英文，但我想要中文

prompt 会跟随 Magpie 的 UI 语言：在 Magpie 设置页把"Language"切到"中文"，再次抓取就会生成中文 tags。

### LLM 调用失败了，会影响保存到 GitHub 吗？

不会。LLM 是**增强**而非**必需**。任何失败（超时、key 错、CORS、模型胡言乱语）Magpie 都会**静默 fallback** 到原来的 meta tags 路径，文章照常保存。错误会写到浏览器控制台供你调试。

### 大模型会乱花钱吗？

tags 任务每次约 300-800 input tokens + 50-100 output tokens。以 OpenAI gpt-4o-mini 价格估算（输入 $0.15/M、输出 $0.60/M），**每抓 100 篇文章约 $0.01–0.03**。比一杯咖啡还便宜。

后续阶段会上线的 formatMarkdown 会贵一些（整篇文章喂进去），届时会有专门的成本提示。

## 关闭 AI 增强

随时去 **🤖 AI 增强** 栏目：
- **临时关闭**：取消勾选 "启用 AI 增强"，再点 **保存**。配置仍保留，下次想用一键开
- **彻底清空**：点 **清空**，所有 LLM 配置（包括 API Key）从本地存储里删掉
