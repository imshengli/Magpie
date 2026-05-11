# Magpie · 图床使用指南

> **图床**让 Magpie 把图片传到外部 S3 兼容存储（AWS / R2 / OSS / COS / MinIO 等），文章仓库只保留 markdown，体积大幅缩小。  
> 本文是面向用户的使用手册。

## 它能做什么

| | 默认（图床关闭） | 启用图床后 |
|---|---|---|
| 文章 markdown | 提交到你的 GitHub 仓库 | 同左 |
| **图片文件** | 提交到你的 GitHub 仓库 | **PUT 到你的 S3 bucket** |
| 仓库体积 | 一年下来可能上 GB | **只剩纯文本，几 MB 顶天** |
| 图片 URL | `images/abc.png`（相对路径） | `https://cdn.example.com/magpie/abc.png`（CDN 直链） |
| 离线可读 | ✅（图片在 repo 里） | ⚠️ 依赖图床可用 |
| 上传失败 fallback | — | ⛑ 自动 fallback 到 GitHub 同仓库 |

## 谁需要

**适合开**：
- 文章里图多（截图 / 图集 / 长文配图）
- 已经有 R2 / OSS / COS / S3 账号（或愿意申请一个）
- 在意 GitHub 仓库体积（5GB 软上限 / clone 速度 / push 等待）
- 想用 CDN 加速图片访问

**可以跳过**：
- 文章以纯文字为主
- 不想多管一个 bucket
- 优先要"完全本地化、关掉图床仍能读图"

## 配置流程

1. 准备一个 S3 兼容的 bucket（见下方 [推荐配置](#推荐配置)）
2. 拿到 4 个东西：`endpoint` / `region` / `bucket name` / `access key + secret key`
3. **给 bucket 配 CORS**（这步 90% 的人会卡，见下方 [CORS 配置](#cors-配置必须做)）
4. 打开 Magpie 选项页 → 左侧 **🖼️ 图床**
5. 存储位置选 **S3 兼容图床**
6. 填上面 4 个字段；可选 `Path Prefix`（推荐 `magpie/` 让图集中）和 `Public URL Base`（CDN 域名）
7. 点 **测试上传**，看到绿色 ✓ 即可
8. 点 **保存**

下次抓取文章时，wizard 第 1 步（提取）会出现 "上传到图床 X/Y" 进度条。

## 推荐配置

### Cloudflare R2（强推 —— 0 出口流量费）

| 字段 | 值 |
|---|---|
| Endpoint | `https://<account-id>.r2.cloudflarestorage.com` |
| Region | `auto` |
| Bucket | 你创建的 bucket 名 |
| Access Key / Secret | R2 dashboard → API Tokens → Create token |
| Public URL Base | 推荐绑自定义域名 / R2.dev 子域 |

### AWS S3

| 字段 | 值 |
|---|---|
| Endpoint | `https://s3.amazonaws.com` |
| Region | `us-east-1` / `ap-east-1` 等 |
| Bucket | 你的 bucket 名 |
| Access Key / Secret | IAM user 创建并赋 PutObject 权限 |

### 阿里云 OSS（S3 兼容 endpoint）

| 字段 | 值 |
|---|---|
| Endpoint | `https://oss-cn-hangzhou.aliyuncs.com`（看你的 region） |
| Region | `oss-cn-hangzhou` |
| Bucket | 你的 bucket 名 |
| Access Key / Secret | RAM 用户 + OSS PutObject 权限 |

### 腾讯云 COS（S3 兼容 endpoint）

| 字段 | 值 |
|---|---|
| Endpoint | `https://cos.ap-shanghai.myqcloud.com`（看你的 region） |
| Region | `ap-shanghai` |
| Bucket | `bucketname-1234567890`（COS 的 bucket 名带 appid 后缀） |
| Access Key / Secret | CAM 子账号 + COS PutObject 权限 |

### MinIO（自部署）

| 字段 | 值 |
|---|---|
| Endpoint | `https://your-minio.example.com` |
| Region | `us-east-1`（默认） |
| Bucket | 你创建的 bucket |
| Access Key / Secret | MinIO console 创建 |

## CORS 配置（必须做）

浏览器扩展直接 PUT 到 S3 时，浏览器会发 OPTIONS 预检请求。S3 默认拒绝跨域，必须在 bucket 上开 CORS。

### Cloudflare R2

R2 dashboard → 你的 bucket → Settings → CORS Policy → 加：

```json
[
  {
    "AllowedOrigins": ["chrome-extension://*"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

### AWS S3

S3 console → bucket → Permissions → Cross-origin resource sharing (CORS)：

```json
[
  {
    "AllowedOrigins": ["chrome-extension://*"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag"]
  }
]
```

### 阿里云 OSS

OSS 控制台 → bucket → 数据安全 → 跨域设置 → 创建规则：
- 来源：`chrome-extension://*`
- Method：`PUT`、`GET`、`HEAD`
- Allowed Headers：`*`
- Expose Headers：`ETag`

### 腾讯云 COS

类似阿里云 OSS。COS 控制台 → 安全管理 → 跨域访问 CORS 设置。

### MinIO

```bash
mc anonymous set-cors my-alias/my-bucket '[{"AllowedOrigins":["chrome-extension://*"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["*"]}]'
```

## 隐私 & 安全

- **Access Key 仅存本地**：放在 `chrome.storage.local`，与 GitHub PAT 同等待遇。Magpie 没有任何后端、不会代理你的 key
- **请求直连**：浏览器直接 fetch PUT 到上面 `endpoint`，没有中间人
- **签名在浏览器内做**：AWS Signature V4，HMAC-SHA256，纯 Web Crypto API 实现，[源码可审](https://github.com/imshengli/Magpie/blob/main/src/lib/images/sign-s3.ts)
- **可以随时关闭**：把存储位置切回 GitHub 同仓库即可
- **完整隐私政策**见 [PRIVACY.md](./PRIVACY.md)

## 常见问题

### 测试上传报"网络错误"，但 endpoint 在浏览器里能打开

99% 是 **CORS** 配置问题。照上方 [CORS 配置](#cors-配置必须做) 给 bucket 加策略后再试。

### 测试上传报"认证失败"

- Access Key / Secret Key 错了
- 或 IAM 用户没有 `PutObject` 权限（bucket policy 也要允许）
- COS 用户：bucket name 要带 `-{appid}` 后缀

### 测试上传报"超时"

默认 10 秒。如果你的 endpoint 在国外、又要从国内访问，可能太短。换更近的 region 或自部署 MinIO。

### Public URL Base 怎么填？

不填的话 Magpie 会用 `<endpoint>/<bucket>/<key>` 作为公开 URL。但很多 S3 服务的"上传 endpoint"和"读取 endpoint"不一样：

- **R2**：上传走 `*.r2.cloudflarestorage.com`，但建议绑自定义域名或用 `*.r2.dev` 作为 Public URL Base
- **AWS S3 + CloudFront**：上传走 S3，读取走 `https://d123.cloudfront.net`，填 CloudFront 域名
- **阿里云 OSS**：上传/读取通常同 endpoint，可以不填

如果你给 bucket 绑了自定义域名，把它填到 Public URL Base 即可。

### 上传失败会丢图吗？

**不会**。Magpie 的 fallback 策略：图床上传失败的图自动回退到 GitHub 同仓库，markdown 引用相对路径。文章不会因为图床问题保存失败。控制台会有 `[Magpie] S3 upload failed, falling back to repo` 警告。

### 图床上的图会重复上传吗？

Magpie 用 **SHA-256 哈希命名**图片 + **按日期归档** key，最终 key 形如 `magpie/2026/05/10/abc123.png`。

- **同一天内**的相同图（跨文章）传到同一 key，bucket 端覆盖 = dedup
- **不同日期**的相同图会出现在各自日期目录下，**不跨日 dedup**

这是有意的 trade-off：按日期归档对 bucket 浏览友好（比如想清理 2025 年的旧图直接删 `2025/` 目录），代价是同一张图可能在不同日期目录里各存一份。绝大多数场景这点重复存储可以忽略。

### 图片在 bucket 里的目录结构

```
<pathPrefix>/<YYYY>/<MM>/<DD>/<sha8>.<ext>

# 例：pathPrefix = "magpie/"
magpie/2026/05/10/abc12345.png
magpie/2026/05/10/def67890.jpg
magpie/2026/05/11/...
```

日期用本地时区，跟文章 repo 里 `articles/2026-05-10-{slug}/` 的日期对得上。

### 图床的费用大概多少？

以 R2 为例：
- 存储：$0.015 / GB / 月
- 写请求：$4.5 / 100 万次（PutObject）
- **出口流量：$0**（这是 R2 的杀手锏）

抓 1000 篇文章每篇平均 5 张 200KB 图 = 1GB 存储 = 每月 ~$0.02。基本可忽略。

### 历史已经在 GitHub 仓库的图怎么办？

启用图床**只影响新文章**。已有在 repo 里的图保持不动。如果想全部迁移：自己写脚本把 `articles/*/images/*.png` 移到 bucket 然后改 markdown 里的引用即可（Magpie 没自动迁移工具）。

## 关闭图床

随时去 **🖼️ 图床** 栏目：
- **临时切回**：存储位置选 "GitHub 同仓库"，再点 **保存**。S3 配置仍保留
- **彻底清空**：点 **清空**，所有 S3 配置（包括 Access Key）从本地存储里删掉
