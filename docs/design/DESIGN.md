# Magpie 设计系统 (DESIGN.md)

> 本文按 [awesome-design-md](https://github.com/VoltAgent/awesome-design-md) 的 9 章结构组织，主要给 AI 代码生成工具用 ——
> 把整份文件喂给 LLM，它就能复刻 Magpie 风格的 UI，而不需要凭手感乱配颜色和字号。

---

## 1. 视觉主题

**关键字**：clean · minimal · native · 安静的工具感

Magpie 是一个浏览器扩展，"帮你把好文章存起来"。它**不该抢戏**：所有 UI 是为内容服务的中性容器，不是装饰本身。

| 对标 | 不对标 |
|---|---|
| macOS 系统设置面板 | Material Design 高饱和鲜艳风 |
| Linear / Notion 浅色模式 | 拟物化 / 玻璃态 |
| GitHub UI | 重投影 + 多层渐变 |
| Stripe Dashboard 表格 | 大量微交互堆叠 |

**情绪色彩**：温和、专注、克制。给用户"它在帮我做事"而不是"看我多酷"的感觉。

---

## 2. 色彩系统

### 品牌色

```
--color-primary        #4caf50    Material Green 500 — 按钮/链接/活动状态/进度
--color-primary-dark   #43a047    主色按钮 hover
--color-primary-tint   #2e7d32    亮色模式 active 文字
--color-primary-soft   #a5d6a7    暗色模式 active 文字
```

### 辅色

```
--color-amber          #ffc107    隐私提示卡边框
--color-amber-warn     #ff9800    config warn / test-result warn
--color-blue           #42a5f5    confetti 冷色点缀
```

### 语义状态

```
--color-success        #4caf50    （复用主色）
--color-error          #e53935    错误状态、failed status
--color-warn           #ff9800    （复用 amber-warn）
```

### 中性表层 (Surface) — 浅色模式

```
--bg-0          #fafafa    body 底层（popup / options window 的底）
--bg-1          #ffffff    卡片层（options app 卡片 / popup-content sticky bg）
--bg-2          #f5f6f8    sidebar 浅灰区分背景
--text-strong   #1a1a1a    主文字
--text-muted    opacity 0.65-0.85（基于 currentColor）
```

### 中性表层 (Surface) — 暗色模式

```
--bg-0          #0f0f0f    body 底层
--bg-1          #1a1a1a    卡片层 / panel sticky bg
--bg-2          #161616    sidebar 暗背景（比卡片层更暗一档）
--text-strong   #eeeeee    主文字
```

### 透明叠层（线/分隔/hover bg）

```
--line-soft     rgba(127, 127, 127, 0.15)    分隔线 (border-bottom on view header)
--line          rgba(127, 127, 127, 0.25)    fieldset / 输入框边框
--line-strong   rgba(127, 127, 127, 0.35)    按钮 ghost 边框
--bg-hover      rgba(127, 127, 127, 0.08)    nav-item hover / btn ghost hover
--bg-tint       rgba(127, 127, 127, 0.05)    内容卡片底色（about-card / guide-card）
--bg-active     rgba(76, 175, 80, 0.12)      nav-item--active 浅色模式
--bg-active-d   rgba(76, 175, 80, 0.18)      nav-item--active 暗色模式
```

### 撒花色板（仅 commit 成功庆祝用）

```
['#4caf50', '#ffc107', '#42a5f5']
```

3 色克制方案：主绿 + 暖琥珀 + 冷蓝。**禁止再加紫/红/青**这类无关品牌的庆祝色。

---

## 3. 排版规则

### 字体族

```
--font-sans: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif
--font-mono: 'SF Mono', Menlo, monospace
```

不引入 Google Fonts，让系统决定 — 一来零网络开销，二来在每个平台都"原生感"最强。

### 字号刻度（5 档常规 + 2 档放大）

| Token | px | 用途 |
|---|---|---|
| `--text-xs` | 12 | hint / meta / chip / config-label / progress text / form hint |
| `--text-sm` | 13 | nav-item / button / form label / status / test-result body |
| `--text-base` | 14 | body / form input / view subtitle / about-prose body |
| `--text-md` | 16 | popup title / sidebar name / guide-step h3 / about-prose h3 |
| `--text-lg` | 20 | view-title (页面级) |
| `--text-xl` | 24 | feedback card icon / about-prose 装饰大字符 |
| (装饰) | 64 | onboarding 庆祝大字符（仅 1 处） |

**禁忌字号**：10 / 11 / 15 / 18 / 22 / 26 / 28（已清理，新增 UI 不要再用）。

### 字重

```
400 normal     正文
500 medium     特殊场景（很少用）
600 semibold   nav-item active / 标题 / chip / strong
700 bold       仅 stepper checkmark 等需要强对比的位置
```

### 行高

```
--leading-tight  1.4    标题
--leading-base   1.5    config / status / 紧凑表单
1.6                     ai-privacy / about-prose lists
--leading-loose  1.7    长正文 (about-prose body / test-result)
```

### 字距

```
letter-spacing: 0.01em    所有 sidebar__name / view-title / page__header h1
```

轻微正向 letter-spacing 让品牌字眼显得更稳。**不用负字距**（紧凑感不属于 Magpie 的语气）。

---

## 4. 组件样式

### 按钮

```css
/* Ghost (默认) */
padding: 8px 16px
font-size: 13px
border: 1px solid var(--line-strong)
border-radius: 6px
background: transparent
hover: background var(--bg-hover)

/* Primary */
background: var(--color-primary)
border-color: var(--color-primary)
color: #fff
hover: background var(--color-primary-dark)
```

按钮永远是 **flex 居中 + 长度自适应内容**，**不强制铺满**（除非在 `.panel__action--row .btn` 这种"双按钮平分"场景）。

### 输入框

```css
padding: 10px 12px
font-size: 14px
border: 1px solid var(--line)
border-radius: 6px
background: transparent
focus: border-color var(--color-primary)
transition: border-color 0.15s
```

不加 box-shadow focus ring。borderchange 已经够明显。

### Checkbox / Radio

```css
width: 16px; height: 16px
accent-color: var(--color-primary)
cursor: pointer
```

用原生 `<input>` + `accent-color`，不自己画。

### Sidebar nav-item

```css
padding: 9px 12px
border-radius: 6px
font-size: 13px
gap: 10px (icon + label)
hover: background var(--bg-hover)
active: background var(--bg-active) + color var(--color-primary-tint) + font-weight 600
```

### 卡片

```css
/* 浅卡片 (about-card / guide-card / feedback-card 默认) */
background: var(--bg-tint)
border-radius: 8-10px
padding: 14-20px
（无阴影）

/* 浮起卡片 (options .app / sidebar+content 容器) */
background: var(--bg-1)
border-radius: 10px
box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05)
```

### Wizard stepper

3-4 个圆点 + 连接线，状态：
- `pending` 灰底 / `active` 主色 + 脉冲动画 / `done` 主色 + 白勾 / `error` 红 + 白× / `skipped` 虚线灰

### Confetti

纯 CSS keyframe + JS spawn 30 颗粒子。仅 commit 成功使用。粒子 3 色（见 §2）。

### 状态条 (status / test-result)

```css
border-left: 3px solid var(--color-success | error | warn)
background: rgba(127,127,127,0.08)
padding: 14px 16px
border-radius: 8px
```

### Icon button (右上角齿轮)

```css
28×28
opacity: 0.6 → hover 1.0
hover: transform rotate(60deg)
（不加 hover background — 太花）
```

---

## 5. 布局原则

### 间距刻度

| 档位 | 用途 |
|---|---|
| **主刻度**: 4 / 8 / 12 / 16 / 24 / 32 | 90% 场景首选 |
| **过渡刻度**: 10 / 14 / 20 | 紧凑场景过渡值 (form gap / button padding 等) |
| **细节微调**: 1 / 2 / 3 / 5 / 9 | 边框 / icon 微调 / 阴影偏移 |

**禁忌间距**: 18 / 22 / 28（已清理，新增 UI 不要再用）。

### 容器宽度

```
popup body         380px (固定)
popup max-height   590px (Chrome popup 600 上限留余)
options app        1000px (固定，居中)
options sidebar    220px
options content    自适应 (~780px)
onboarding         max-width: 720px (居中)
```

### 网格

不用 12 栅格。用 **flex / grid + 内容驱动间距**。需要分几栏的地方（feedback-grid / about-cards）用 `grid-template-columns: repeat(N, 1fr)` + `gap: 12-16px`。

### 留白节奏

```
popup 主 padding: 16px
options sidebar padding: 24px
options content padding: 24px
view-header margin-bottom: 24px (含 16px padding-bottom + border-bottom)
卡片内 padding: 14-20px
```

中等密度。不像 Notion 那么稀疏，不像数据 dashboard 那么挤。

---

## 6. 深度系统

只用一种阴影，全场景复用：

```
--shadow-card        0 1px 3px rgba(0, 0, 0, 0.05)    浅色模式
--shadow-card-dark   0 1px 3px rgba(0, 0, 0, 0.3)     暗色模式
```

仅用于 options `.app` 卡片。其他场景（按钮 hover / 输入框 focus / sticky button bar）**不用阴影**，靠背景色变化和 border 区分层级。

### z-index

```
默认                0
panel__action sticky    2
confetti                9999
```

层级少 = 不容易乱。

---

## 7. 设计禁忌

🚫 **Material Design 高饱和风** —— 不要 Material Indigo / Pink Accent / 大圆角 12px+ 的元素

🚫 **厚阴影** —— 不要 `box-shadow: 0 4px 16px rgba(0,0,0,0.2)` 这类"卡片悬浮感"

🚫 **复杂渐变** —— `linear-gradient` 不超过 2 stop。`radial-gradient` 别用

🚫 **动效叠加** —— 单元素同时 fade + slide + scale + rotate 是禁忌。最多 fade + transform 二选一

🚫 **Emoji 当装饰** —— UI 装饰用 inline SVG 或字符。Emoji 仅用于"有语义的位置"（feedback card icon / nav-item icon / 提示性标签）

🚫 **字号系统外的值** —— 11 / 15 / 18 / 22 / 26 / 28 px 已清理。新增 UI 必须从 12 / 13 / 14 / 16 / 20 / 24 选

🚫 **间距系统外的值** —— 18 / 22 / 28 px 已清理。优先 4 / 8 / 12 / 16 / 24 / 32

🚫 **过深的纯黑背景** —— 不要 `#000`。暗色模式 surface 三档：#0f0f0f / #161616 / #1a1a1a

🚫 **多色 chip 集合** —— tag chip 全部用统一的浅绿底 + 深绿字。不按类别染色

🚫 **focus ring 蓝色** —— 用 `outline: 2px solid var(--color-primary)` + 2px offset，**不用浏览器默认蓝**

---

## 8. 响应式行为

**Magpie 不做响应式断点。** 它是浏览器扩展，三种容器固定形态：

| 容器 | 形态 |
|---|---|
| **popup** | 固定 380×auto，max-height 590px，超出内部滚动 + sticky 按钮 |
| **options** | 固定 1000px 居中，浏览器窗口 < 1000 时横滚 |
| **onboarding** | max-width 720px 居中，单列流式（独立 tab 全屏） |

### 触摸目标

```
按钮  click target ≥ 36px 高 (8px 上下 padding + 13px line-height ≈ 36px)
nav-item ≥ 36px 高 (9px padding + 13px line-height)
icon-btn 28×28px (略小，靠 hover 反馈补偿)
chip remove × ≈ 18px (辅助操作，可接受)
```

### 暗色模式

完全自动跟随 `prefers-color-scheme: dark`。所有交互组件都有暗色对应规则，不靠用户开关切换。

---

## 9. AI 提示指南

复制下面这段给 AI 让它复刻 Magpie 风格：

```
你正在为 Magpie 浏览器扩展写新的 UI（HTML + CSS）。

设计风格：clean / minimal / native macOS 浅色感。
不是 Material Design，不是 Tailwind 默认蓝。

===== 颜色 =====
主色   #4caf50 (Material Green 500)
辅色   #ffc107 (琥珀，仅警告/提示场景)
错误   #e53935
背景   浅色 #fafafa / 暗色 #0f0f0f
卡片   浅色 #ffffff / 暗色 #1a1a1a
分隔   rgba(127, 127, 127, 0.15)
字色   浅色 #1a1a1a / 暗色 #eeeeee

===== 字号（必须从这套选） =====
12 (hint/meta) · 13 (button/nav) · 14 (body/input) · 16 (h3) · 20 (页面标题)

===== 间距（首选这套） =====
4 / 8 / 12 / 16 / 24 / 32
（紧凑场景可用 10 / 14 / 20 作为过渡）

===== 字体 =====
-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif
等宽用 'SF Mono', Menlo, monospace

===== 圆角 =====
按钮/输入：6px
卡片：8-10px

===== 阴影 =====
只用：0 1px 3px rgba(0, 0, 0, 0.05)
不用其他阴影

===== 暗色模式 =====
@media (prefers-color-scheme: dark) 提供对应规则。
不要靠 JS 开关切换。

===== 严禁 =====
× 多色 tag / chip
× 复杂渐变（≥ 2 stop）
× 厚阴影（opacity > 0.1）
× 字号 11 / 15 / 18 / 22 / 26 / 28
× 间距 18 / 22 / 28
× 浏览器默认蓝色 focus ring（用主色 outline）
× 拟物化 / 玻璃态 / 重边框装饰
```

### 给 AI 的额外约束

如果生成的 UI 涉及：
- **新组件** → 从现有组件衍生（按钮/输入/卡片/nav-item/状态条），不发明新形态
- **新页面** → 复用 `.view + .view__header + .view__title + .view__subtitle` 模式
- **新交互** → fade / slide / opacity 三选一，不叠加
- **新颜色** → 不要新增主色，用语义状态色或主色衍生
- **新字号** → 必须从 12/13/14/16/20/24 选，不要发明 15/17/19

---

**最后更新**：2026-05-09，对应 v0.6.0 之后的 UI 状态。  
**修订流程**：当 UI 风格做大调整（换主色、改字号系统、加新组件类型）时，同步更新本文件。
