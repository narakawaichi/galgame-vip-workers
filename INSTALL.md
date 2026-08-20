# 安装与部署

本项目是一个 Cloudflare Workers 应用，不依赖宝塔、PM2、MySQL、Prisma 或本地上传目录。业务数据保存在 D1，所有上传媒体保存在 R2。

## 1. 环境要求

- Node.js 20 或更高版本
- pnpm 10 或更高版本
- 可管理 Workers、D1、R2、KV、Analytics Engine 的 Cloudflare 账号
- 已登录 Wrangler：`pnpm exec wrangler login`

```powershell
git clone https://github.com/DearLicy/galgame-vip-workers.git
cd galgame-vip-workers
pnpm install --frozen-lockfile
Copy-Item wrangler.example.jsonc wrangler.jsonc
Copy-Item .dev.vars.example .dev.vars
```

`wrangler.jsonc` 与 `.dev.vars` 是本机/账号私有配置，均不会进入 Git。不要在它们中保存到公开仓库。

## 2. 创建 Cloudflare 资源

以下命令使用文档中的默认名称。你可以改用自己的名称，但数据库名需要和 `wrangler.jsonc` 一致；若不是 `galgame-vip`，后续迁移前设置 `D1_DATABASE_NAME`。

```powershell
pnpm exec wrangler d1 create galgame-vip --location apac
pnpm exec wrangler r2 bucket create galgame-vip-media --location apac
pnpm exec wrangler kv namespace create galgame-vip-cache
```

把 D1 命令返回的 UUID 填入 `wrangler.jsonc` 的 `d1_databases[0].database_id`，把 KV 命令返回的 ID 填入 `kv_namespaces[0].id`。R2 只需要保持 `bucket_name` 与实际桶名一致。

`analytics_engine_datasets` 中的 `galgame_vip` 会作为 Analytics Engine 绑定使用。可按项目需要替换成自己的数据集名称。

## 3. 配置本地和生产密钥

在 `.dev.vars` 中填写本地开发用的 `SHIORI_JWT_SECRET` 与 `SHIORI_KMS_KEY`。JWT 密钥至少 32 个字符；KMS 密钥使用 64 位 hex、44 位 base64，或 32 字节 ASCII。

生产环境通过 Workers Secrets 写入，不要把真实值放在 `wrangler.jsonc`：

```powershell
pnpm exec wrangler secret put SHIORI_JWT_SECRET
pnpm exec wrangler secret put SHIORI_KMS_KEY
```

按提示输入新生成的随机值。首次上线和发生泄露时都应更换这两个密钥。

## 4. 初始化与本地运行

```powershell
pnpm db:apply
pnpm cf:dev
```

打开 `http://127.0.0.1:8787/setup`，创建首位管理员。站点初始化完成后该地址会自动关闭；普通账号是否允许注册由后台设置决定。

Windows 上如果 OpenNext 遇到 symlink 或 `EPERM`，可执行：

```powershell
pnpm install --config.node-linker=hoisted --frozen-lockfile
```

也可以在 WSL 或 GitHub Actions 的 Ubuntu 环境构建。

## 5. 部署到 Cloudflare

先将 `wrangler.jsonc` 中的两个站点 URL 改为你的正式 HTTPS 地址，然后应用远程数据库迁移并部署：

```powershell
pnpm db:apply:remote
pnpm cf:build
pnpm cf:deploy
```

远程迁移必须使用项目提供的 `pnpm db:apply:remote`。其中包含需要按文件导入的 SQLite 触发器，直接使用 `wrangler d1 migrations apply --remote` 可能无法正确执行完整迁移。

如果使用非默认 D1 数据库名，先在当前 PowerShell 会话设置：

```powershell
$env:D1_DATABASE_NAME = 'my-galgame-db'
pnpm db:apply:remote
```

## 6. 绑定正式域名

1. 将域名接入与 Worker 相同的 Cloudflare 账号。
2. 在本机 `wrangler.jsonc` 设置 `"workers_dev": false`。
3. 增加自定义域名路由，例如：

```jsonc
"routes": [
  { "pattern": "example.com", "custom_domain": true },
  { "pattern": "www.example.com", "custom_domain": true }
]
```

4. 将 `SITE_URL` 和 `NEXT_PUBLIC_SITE_URL` 改为 `https://example.com`，再次执行 `pnpm cf:deploy`。
5. 在 Cloudflare DNS/Workers 页面确认域名已绑定且 HTTPS 正常。

## 7. 上线后配置

- 后台“设置 → 邮件”：填入外部 SMTP 服务、用户名、授权码、发件人名称和发件人邮箱。Workers 无法连接 SMTP 25 端口，请使用 465 或 587。
- 后台“Steam”：填入 Steam Web API Key，并配置 Steam OpenID 回调 URL。
- 后台“设置 → SEO / 常规”：更新站点名称、默认 SEO、Logo、Favicon、首页/登录背景图。
- 后台“布局编辑器 / 导航”：配置前台首页区块和顶部导航。

SMTP 收件人由用户输入的邮箱决定，不会被固定为站点域名邮箱。SMTP 服务必须允许当前发件人地址进行发送。

## 8. 验证与排错

```powershell
pnpm lint
pnpm typecheck
pnpm cf:build
pnpm exec wrangler tail galgame-vip-workers
```

- `PBKDF2` 迭代数被限制为 100000，以符合 Workers Web Crypto 上限；密码最少 6 位。
- 如果 R2 图片无法显示，检查 `MEDIA_BUCKET` 绑定、对象权限和 `/media/*` 路由。
- 如果邮件发送失败，检查 SMTP 465/587、TLS 配置、发件人授权及 `SHIORI_KMS_KEY` 是否已写入 Worker Secret。
- 如果首次管理员创建失败，确认远程 D1 已执行 `pnpm db:apply:remote`，并访问 `/setup` 而不是 `/admin`。

更多 Cloudflare 绑定说明见 [docs/cloudflare-deployment.md](./docs/cloudflare-deployment.md)。
