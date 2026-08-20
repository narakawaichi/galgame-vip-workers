# Cloudflare 资源配置

这份说明补充 [INSTALL.md](../INSTALL.md)，用于核对 Worker 所需的 Cloudflare 绑定。公开仓库不包含任何生产资源 ID、域名或密钥。

| 绑定 | Cloudflare 产品 | 用途 |
| --- | --- | --- |
| `DB` | D1 | 用户、内容、分类、标签、菜单、评论、通知、友情链接及站点配置 |
| `MEDIA_BUCKET` | R2 | 所有上传图片、视频、附件及媒体元数据对应的对象 |
| `APP_CACHE` | KV | 限流、Steam 数据和短期缓存 |
| `ANALYTICS` | Analytics Engine | Worker 运行状况事件 |
| `ASSETS` | Workers Static Assets | OpenNext 构建后的静态资源 |

## 配置文件

复制 [`wrangler.example.jsonc`](../wrangler.example.jsonc) 为本机 `wrangler.jsonc`。将两个全零占位 ID 换成创建资源时获得的真实 ID；这个真实配置文件必须保持在 Git 忽略列表中。

```powershell
Copy-Item wrangler.example.jsonc wrangler.jsonc
pnpm exec wrangler d1 create galgame-vip --location apac
pnpm exec wrangler r2 bucket create galgame-vip-media --location apac
pnpm exec wrangler kv namespace create galgame-vip-cache
```

R2 的绑定只需要桶名；D1 与 KV 需要填入命令输出中的 ID。Analytics Engine 数据集名称由 `analytics_engine_datasets` 配置决定。

## Secrets

下列值不能写入仓库：

```powershell
pnpm exec wrangler secret put SHIORI_JWT_SECRET
pnpm exec wrangler secret put SHIORI_KMS_KEY
```

Steam API Key、SMTP 授权码和发件人信息在管理员后台配置，并在 D1 中保存。导出 D1 数据库前应清理这些记录。

## 部署顺序

```powershell
pnpm db:apply:remote
pnpm cf:build
pnpm cf:deploy
```

`pnpm db:apply:remote` 使用项目的文件导入器，并记录到 `d1_migrations`。请勿将生产 D1 导出、R2 对象或 `.wrangler` 本地状态上传到 GitHub。

## 域名与可观测性

在 `wrangler.jsonc` 中为自己的域名添加 `custom_domain` 路由，并将 `SITE_URL` 与 `NEXT_PUBLIC_SITE_URL` 改为该 HTTPS 地址。部署后访问 `/api/health`，再在 Analytics Engine 查询 `ANALYTICS` 数据集以验证运行状况事件。
