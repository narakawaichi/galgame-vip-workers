# galgame-vip-workers 代码审查报告

> 审查对象：`D:/资源站重要/cf-galgame/galgame-vip-workers`（Next.js 15 App Router + Cloudflare Workers/open-next + D1 SQLite）
> 审查日期：2026-08-28
> 方法：`tsc --noEmit` 与 `eslint --max-warnings=0` 全量零错误通过 → 聚焦安全/鉴权/数据一致性/运行时逻辑；并行派出 3 个深度审查子代理（安全鉴权 / 数据逻辑 / API+前端），并对每条高危发现做源码逐行核验。

## 严重程度图例

| 等级 | 含义 | 处理优先级 |
|------|------|-----------|
| 致命 | 可被未授权方直接利用，造成内网探测/数据泄露/合规事故 | 立即修复 |
| 严重 | 可被利用或造成线上数据/内容损坏，影响安全或业务 | 本迭代修复 |
| 一般 | 满足条件可触发，或设计不安全默认，需加固 | 计划修复 |
| 轻微 | 健壮性/加固项，影响小 | 有空再修 |

---

## 一、致命（Critical）

### C1. 未授权 SSRF 代理（重定向绕过 + DNS 重绑定）
- **文件**：`src/app/api/public/links/inspect/route.ts:9-17`、`src/lib/friend-links-inspect.ts:34-37, 151-172`
- **表现**：
  - `/api/public/links/inspect` 是 **GET 公开接口，无任何 `requireUser`/`requireAdmin` 鉴权**，服务端代发请求并把抓取到的 `<title>/<meta>` 回传。
  - `inspectFriendLink` 使用 `fetch(target, { redirect: 'follow' })`，但 `isBlockedHost()` **只在解析阶段对初始 URL 的 hostname 校验一次**，跟随跳转后的目标主机不再校验。
  - `isBlockedHost` 仅拦截 IP 字面量（10/127/169.254/172.16-31/192.168/100.64-127 段）、`localhost`、`.local`、`metadata.google.internal`。**域名形式**（如 `10-0-0-1.nip.io`、`attacker.com` 解析到内网）直接放行，与 fetch 连接时解析 DNS 存在 TOCTOU。
- **后果**：未登录攻击者可让 Worker 当 SSRF 跳板，提交合规域名 302 跳转到 `http://169.254.169.254/`（云元数据）或 `http://127.0.0.1:port/`（内网服务），回传内部页面信息，探测/读取内网。
- **修复**：
  1. `redirect: 'manual'`，对每个跳转 hop 重新 `validateFriendLinkUrl` 校验主机；
  2. fetch 后解析实际目标 IP，拒绝私有/链路本地段（不仅拦 hostname）；
  3. 该接口加 `requireUser` 并接入 KV 限流。

### C2. 同源 SSRF 根因影响 `admin/links/fetch-tdk`
- **文件**：`src/app/api/admin/links/fetch-tdk/route.ts:21` → `inspectFriendLink(input.url)`
- **表现**：虽要求 `requireAdmin`，但 `redirect:'follow'` + `isBlockedHost` 缺陷与 C1 完全相同。
- **后果**：任意管理员可借该接口读取内网/云元数据。修复同 C1。

---

## 二、严重（High）

### H1. NSFW 年龄门控服务端未强制（游客可绕过）
- **文件**：`src/app/api/public/posts/route.ts:51`、`src/lib/content-repository.ts:1081`、`src/app/api/public/posts/[slug]/route.ts:6-11`、`src/lib/nsfw.ts`
- **表现**：
  - 列表接口 `hideNsfw: url.searchParams.get('hideNsfw') === '1'` 完全由客户端决定；仓库层 `if (input.hideNsfw) filters.clauses.push('post.nsfw = 0')` 仅在客户端传 `1` 时才过滤。游客省略该参数即拿到 NSFW 内容。
  - 详情接口 `getPublicPostBySlug` 只校验 `status='PUBLISHED' AND deleted_at IS NULL`，**不读 `getCurrentUser`、无任何 nsfw 过滤**，NSFW 文章详情对游客直出（应为 404）。
  - `nsfw.ts` 的设计意图是「guest 列表过滤 nsfw=0、详情 404」，但 API 层从不调用 `viewerCanReadNsfw`/`listShouldHideNsfw`（仅前端组件用）。
- **后果**：年龄/内容分级门控形同虚设，18+ 内容可被脚本/游客直接拉取，存在合规与声誉风险。
- **修复**：列表与详情接口均 `getCurrentUser()`，对 guest 强制 `hideNsfw=true` 且 NSFW 详情返回 404，绝不信任客户端 `hideNsfw` 参数。

### H2. Steam 第三方 HTML 存储型 XSS
- **文件**：`src/lib/content-input.ts:63-65`、`src/lib/steam/mapper.ts`、`src/components/public/steam-layout.tsx:405, 1033`
- **表现**：
  - `aboutTheGame` / `pcRequirementsMin` / `pcRequirementsRec` 在 `content-input.ts` 中**仅校验长度**（`z.string().max(...)`），写入端未调用 `sanitizePostHtml`；`mapper.ts` 也无净化。
  - `steam-layout.tsx` 把 `effectiveContent`（回退自 `game.aboutTheGame`）和 `pcRequirements`（PC 需求）经 `dangerouslySetInnerHTML` 直接渲染；`pc_requirements` 路径对**所有游戏文章恒触发**。
- **后果**：Steam 合作方在「关于本作/系统需求」中植入的 `<img src=x onerror=...>`、`<svg onload=...>`、`javascript:` 链接将在本站所有访客浏览器执行（存储型 XSS）。
- **修复**：写入与渲染两处统一 `sanitizePostHtml(game.aboutTheGame)` / `sanitizePostHtml(min)` / `sanitizePostHtml(rec)`，与 `contentHtml` 一致。

### H3. 内存限流器在 Workers 跨 isolate 失效
- **文件**：`src/lib/auth/rate-limit.ts:11-73`（`publicLimiter` 等模块级 `lru-cache` 单例）、使用点 `public/links/inspect`、`public/links/apply`、`public/downloads/[id]/report`、`public/downloads/[id]/click`
- **表现**：Cloudflare Workers 每个 isolate 拥有独立内存、随负载水平扩容，模块级单例**不跨 isolate 共享**，且 isolate 回收即清零。项目已有正确的 KV 版 `consumeRateLimit`（`src/lib/cloudflare/rate-limit.ts`）却未被这些公开接口使用。
- **后果**：60/分钟这类限制只是「单 isolate 单窗口」软约束，攻击者分散请求即可绕过；配合 C1 放大 SSRF 代理的滥用，友链申请/下载上报/点击可被刷量。
- **修复**：公开接口统一改用 KV `consumeRateLimit(namespace, subject, max, window)`（subject 用 `getClientIp` 或用户 ID）。

### H4. 媒体删除不检查入站引用
- **文件**：`src/lib/media-repository.ts:648-686`（`deleteMediaAsset`）
- **表现**：删除前**不查询** `posts.cover_media_id`、`post_images.media_id`、`game_posts.*_media_id`、`categories/tags.cover_media_id`、`users.avatar/banner_media_id`、`site_config.*_media_id` 等引用，直接物理删 R2（`deleteR2Object`）并软删元数据行（`deleted_at`）。schema 中 `ON DELETE RESTRICT` 只对硬删除生效，软删绕过。
- **后果**：运营误删一个被多篇文章引用的媒体，线上大量封面/图片/头像静默消失（LEFT JOIN 的 `deleted_at IS NULL` 过滤生效），且 R2 对象已物理删除不可恢复。
- **修复**：删除前查询上述引用表，存在引用则拒绝删除（或先置空引用再删）。

---

## 三、一般（Medium）

### M1. 评论树删除依赖外键级联，级联未生效则变孤儿
- **文件**：`src/lib/comment-repository.ts:289-320`（`deleteCommentTree`）
- **表现**：递归 CTE 仅用于**计数**；实际 `DELETE FROM comments WHERE id IN (${placeholders})` 只删传入的根 id，依靠 `comments.parent_id REFERENCES comments(id) ON DELETE CASCADE` 级联。若 D1 连接未启用外键（`PRAGMA foreign_keys`），子评论 `parent_id` 指向已删根 → 孤儿，且返回「删除数」是整棵子树大小、实际只删了根。
- **修复**：用同一个递归 CTE 直接删除子树（`DELETE ... WHERE id IN (WITH RECURSIVE ...)`）。

### M2. 大 PHOTO 文章写入跨 batch 非原子
- **文件**：`src/lib/content-repository.ts`（`runStatementBatches`、约 :2732 / :3036）
- **表现**：`runStatementBatches` 按 `D1_BATCH_STATEMENT_LIMIT=80` 切片成**多个独立 batch**；D1 仅保证单 batch 原子。相册 > 50 张（或标签+相册+下载合计 > 80）时主记录与关联落在不同 batch，后续 batch 抛错已提交部分不回滚 → 文章存在但标签/相册/下载缺失。
- **修复**：单篇文章全部写入控制在**一个** `db.batch()`（D1 单批上限 100）内；超限大相册分多次事务或显式事务。

### M3. `updateComment` 无条件套用客户端 `status`（不安全默认）
- **文件**：`src/lib/comment-repository.ts:275-278`、`src/lib/validators.ts:271-277`
- **表现**：仓库 `updateComment` 对传入 `status` 直接 `columns.push('status = ?')`；`commentUpdateSchema` 允许公开自助更新传 `status: enum(['APPROVED','REJECTED'])`。
- **核验结论**：当前公开路由 `src/app/api/public/comments/[id]/route.ts:26` **已守卫**——只有文章作者或管理员能改 `status`，普通评论作者被 403 拦截，因此「用户绕过审核」在实际调用链上**不成立**。但仓库函数本身不安全，新增调用方易 reintroduce 绕过。
- **修复**：评论状态变更只走审核专用路径（仓库层按调用方角色过滤），不要把 `status` 放入通用 patch 契约。

### M4. `change-email` 新邮箱未经确认即标记已验证
- **文件**：`src/app/api/auth/change-email/route.ts:51-67`
- **表现**：仅用**旧邮箱**验证码授权，新邮箱直接 `SET email = ?, email_verified_at = now()`，未向新邮箱发确认即置 `verified`。
- **后果**：拿到会话者（XSS/共用设备）可把邮箱改成自己可控地址并立即获得「已验证」状态，影响依赖 `email_verified_at` 的后续流程。
- **修复**：新邮箱置未验证，向新邮箱发确认链接/验证码，确认后才 flipping `email_verified_at`。

### M5. 密码重置未吊销现有会话
- **文件**：`src/app/api/auth/reset/route.ts:33-40`
- **表现**：仅 `UPDATE users SET password_hash=?`，未 `revoke` `auth_sessions`。
- **后果**：重置密码后旧设备/被窃会话仍有效，不符合「重置即全面登出」预期。
- **修复**：重置成功后 `UPDATE auth_sessions SET revoked_at=? WHERE user_id=?`。

### M6. 仓库层信任客户端 `authorId` / `role` / `status`
- **文件**：`src/lib/content-repository.ts:2937-2940`（`authorId`）、`src/lib/user-repository.ts:244-245,262-267`（`role`/`status`）
- **表现**：仓库函数直接应用客户端传入的 `authorId` / `role` / `status`；当前 `admin/users/[id]` 路由层有角色守卫（禁非超管改超管、保留至少一名超管），但属不安全默认。
- **后果**：一旦新增复用这些 schema 的路由且漏掉服务端校验，即可转移文章归属 / 提权。
- **修复**：`authorId`/`role`/`status` 变更仅限 `SUPER_ADMIN` 显式操作，普通编辑路径从输入中剔除。

### M7. Steam API Key 明文入 URL（日志泄露）
- **文件**：`src/lib/oauth/steam.ts:90`、`src/lib/steam/user-games.ts:164/213/272`
- **表现**：`?key=${apiKey}` 作为查询参数发送，会落入 Cloudflare/上游/本地访问日志（传输层 HTTPS 不泄露给中间人，但日志侧暴露凭据）。
- **修复**：Steam 仅支持 query key 无法改 header，需在文档标注并避免对该域名开详细访问日志；密钥轮换常态化。

### M8. Steam Key 写入仅 ADMIN（权限模型不一致）
- **文件**：`src/app/api/admin/steam/route.ts:54`（PUT 仅 `requireAdmin`） vs `admin/mail/route.ts`、`admin/security/route.ts`（`requireSuperAdmin`）
- **表现**：SMTP/安全策略需超管，Steam 凭据写入却只需普通管理员。
- **修复**：Steam 密钥写入纳管为 `requireSuperAdmin`，与 SMTP/安全策略一致。

### M9. 公开评论无速率限制
- **文件**：`src/app/api/public/posts/[slug]/comments/route.ts:41-83`（游客 `requireLogin=false` 时可发帖）
- **表现**：无 `RateLimiter`，攻击者可持续灌水评论或刷 `notifyCommentCreated` 邮件/通知。
- **修复**：按 `IP + (me?.id)` 加滑动窗口限流（如 1 分钟 5 条），与 `downloads/[id]/report` 对齐。

### M10. `admin/layout` 路由 `req.json()` 无 `.catch` → 非法 JSON 返回 500
- **文件**：`src/app/api/admin/layout/[scope]/route.ts:47,77`、`[scope]/[id]/route.ts:40`
- **表现**：`const body = await req.json()` 未带 `.catch`，非法 JSON 抛 `SyntaxError`，被外层 `errorResponse` 当作未知错误 → `err('INTERNAL', ..., 500)` 而非 400。
- **修复**：改为 `(await req.json().catch(() => null))`，由 zod 返回 400（与全站其他路由一致）。

### M11. `listPublicAuthorComments` 暴露 PENDING（未过审）评论
- **文件**：`src/lib/content-repository.ts:3276`（`AND comment.status IN ('APPROVED','PENDING')`）
- **表现**：作者公开主页展示其 PENDING 评论，但在文章页不展示 → 公开面不一致且泄露未过审内容。
- **修复**：公开页只查 `status = 'APPROVED'`。

### M12. `publishDuePosts` 在读路径执行写操作
- **文件**：`src/lib/content-repository.ts:1186,1579,1594,3236,3322,3360`
- **表现**：`listPublicPosts`/`getPublicPostBySlug`/作者页/归档/下载榜每次都 `await publishDuePosts(db)`（GET 触发 `UPDATE`）。
- **后果**：写放大、并发重复扫表、定时发布依赖用户访问才触发。
- **修复**：用 Cron/Queue 定时发布，读路径只查 `status='PUBLISHED'`。

### M13. 文章 `contentPlain` 可由客户端提供
- **文件**：`src/lib/content-input.ts:419,433`
- **表现**：`contentPlain: value.contentPlain ?? plainTextFromHtml(contentHtml)`，公开搜索用 `post.content_plain LIKE`。客户端可传入任意 `contentPlain` 操纵搜索命中。
- **修复**：服务端始终 `plainTextFromHtml(contentHtml)` 派生，忽略客户端值。

### M14. 下载榜 `total` 统计口径不一致
- **文件**：`src/lib/content-repository.ts:3374`
- **表现**：items 已过滤 `published + nsfw=0`，但 `SELECT COALESCE(SUM(click_count),0)` 统计**全表**，二者口径不一致。
- **修复**：total 也联 posts 加相同过滤。

### M15. 文章 slug 唯一仅靠 DB UNIQUE，无预检/冲突后缀
- **文件**：`src/lib/content-repository.ts:2597,2945`
- **表现**：`posts.slug` 为 UNIQUE，并发创建同名 slug 一方拿到约束错误（已映射 409），但无自动去重后缀。
- **修复**：创建前 `SELECT 1` 预检并在冲突时追加 `-<n>` 后缀，降低 409 概率。

---

## 四、轻微（Low）

| 编号 | 文件 | 问题 | 建议 |
|------|------|------|------|
| L1 | `src/app/api/admin/mail/route.ts:25` + `src/lib/mail.ts:97` | 邮件配置 GET 把 SMTP 明文密码回传给超管（经 API 往返/浏览器留存） | 仅按需回显或返回脱敏值 |
| L2 | `src/lib/auth/session.ts:152,166` | 会话 Cookie 仅 `production` 才 `Secure`，且无 `__Host-` 前缀；OAuth state cookie 同理 | 始终 `Secure` 并用 `__Host-shiori_session` |
| L3 | `src/lib/auth/password.ts:82` | 密码策略仅长度 ≥6，无复杂度要求（允许 6 位纯数字） | 安全策略增加最小长度/复杂度 |
| L4 | `src/lib/media-repository.ts:303-314` | `resolveImageMediaId` 接受任意站内 `/media/<key>` 或外链 URL 作封面/头像（IDOR-lite） | 限定当前用户上传/公开资源 id；外链仅白名单域名 |
| L5 | `src/lib/download-parser.ts:93` vs `content-repository.ts:2181` | 解析器支持 `ed2k`，但 `downloadUrl` 入库 `new URL` 校验拒绝 `ed2k://` → 该类下载无法保存（前后矛盾） | 入库放行 `ed2k:` 或解析器移除该支持 |
| L6 | `src/lib/media-repository.ts:448-516` | `listMediaAssets` 全桶拉进内存再分页，桶大时内存/耗时线性增长 | 以 D1 元数据分页，R2 `list` 仅定期同步 |
| L7 | `src/lib/bulk-delete.ts:14` | 危险删除确认串由客户端 body 提供，是 UI 摩擦而非安全边界 | 真实防护来自路由角色校验，不要依赖该串 |
| L8 | `src/components/public/post-copyright-footer.tsx:39` | `customHtml` 经 `dangerouslySetInnerHTML` 且当前为死代码；启用即 XSS | 删除或渲染前 `sanitizeRichHtml` |
| L9 | `src/lib/content-input.ts:86` vs `validators.ts:4-9` | 文章 slug 仅拒 `/\/?#/`，允许中文/大写/空格；分类/标签 slug 被严格限制 | 文章 slug 也套 `slugSchema` |
| L10 | `src/lib/api.ts:46-61` | `errorResponse` 对 `SyntaxError`/未知错误统一 500，放大 M10 表现 | 对 `SyntaxError` 显式 400 |
| L11 | `src/lib/*`（少量 `console.error/warn`） | 生产日志少量 info 泄露风险 | 低；可改为结构化日志 |

---

## 五、验证中已排除的「疑似漏洞」（避免过度告警）

- **SQL 注入**：全部 `prepare(...)` 中 `${}` 插值仅来自白名单列名 / `postSortSql` 等固定 `switch` 分支 / `.map(()=>'?')` 占位符 + 绑定参数；LIKE 用 `escapeLike`；排序字段走白名单。**未发现注入**。
- **评论审核绕过（用户自助 APPROVED）**：经核验 `public/comments/[id]/route.ts:26` 已拦截普通作者改 `status`，**不成立**（降为 M3 设计缺陷）。
- **参数化/软删除过滤/计数一致性/时区/分页边界**：逐项核验通过，实现扎实。
- **JWT/会话/角色判定**：`verifyJwt` 校验 HS256+issuer+audience+sid/sub/role 形态；`getCurrentUser` 联合判定过期/吊销/用户状态；除 `admin/audit`（404 桩）外所有 admin 路由均有 `requireAdmin/requireSuperAdmin`，所有 `u/me` 均有 `requireUser`。**基础安全面良好**。

---

## 六、优先级修复清单

1. **C1 / C2** — SSRF：`redirect:'manual'` + 连接前 IP 校验 + DNS 解析校验；`inspect` 加鉴权与 KV 限流。
2. **H1** — NSFW 服务端强制（guest 列表过滤 + 详情 404）。
3. **H2** — Steam 第三方 HTML 写入与渲染统一净化。
4. **H3** — 公开接口改用 KV 限流。
5. **H4** — 删除媒体前查引用。
6. **M1 / M2** — 评论树删除用递归 CTE；大文章写入单 batch 原子。
7. **M4 / M5** — 换绑邮箱确认机制；重置密码吊销会话。
8. **M6 / M7 / M8** — 超管专属字段服务端白名单化；Steam Key 写入统一超管；Key 日志规避。
9. **M9 / M10** — 公开评论限流；layout 路由 `req.json()` 加 `.catch`。

> 备注：tsc 与 eslint 全量零错误，说明工程基线（类型安全、代码规范）扎实；上述均为静态检查无法覆盖的安全/逻辑/运行时问题。
