# galgame-vip-workers（阿晨のSteam）项目说明

> 这份是给"以后的我"看的。用户是编程小白，别指望他记得这些。

## 这个项目是什么

一个 **Galgame / Steam 资源站**，有前台和后台（WordPress 风格）。
不是自己从零写的 —— 是 GitHub 开源项目 **DearLicy/galgame-vip-workers**（MIT）改的。

- 线上地址：**https://steam.hoarfall.com**（2026-11 实测存活，HTTP 200）
- 后台：`/admin`，首个管理员邮箱 `achen@hoarfall.com`
- 跑在 **Cloudflare Workers**（免费计划），域名在 `hoarfall.com` 这个 CF zone 下
- 内容三类：`ARTICLE` 普通文章、`GAME` 游戏（带 Steam 元数据）、`PHOTO` 写真图集
- 技术：Next.js 15 App Router + OpenNext + D1(SQLite) + R2 + KV

## 怎么跑 / 怎么发布（Windows 上照抄）

**这台机器上 pnpm 是坏的**（pnpm 的 safe-delete 在 Windows 上移不进回收站、反复回滚）→ **一律用 npm**。

```powershell
npm install
npm run cf:build     # = opennextjs-cloudflare build
npm run cf:deploy    # = wrangler deploy
npm run db:apply     # 本地 D1 迁移
npm run db:apply:remote
```

**注意（踩过）**：必须调**真实 JS 入口**，不能 `node node_modules/.bin/xxx`（那是 sh 包装脚本，会报 SyntaxError）：

```powershell
# 构建 / 部署的真实入口（用 DSH 托管的 Node，NODE_OPTIONS 必须清空）
$env:NODE_OPTIONS=""
node node_modules/@opennextjs/cloudflare/dist/cli/index.js build
$env:CLOUDFLARE_API_TOKEN="<临时用，别写文件>"
node node_modules/wrangler/bin/wrangler.js deploy
```

本地预览：`npm run cf:dev`（wrangler dev，127.0.0.1:8787），首次访问 `/setup` 建管理员。

## 配置在哪

| 文件 | 说明 |
| --- | --- |
| `wrangler.jsonc` | **被 .gitignore 忽略**，里面有真实 D1 ID / KV ID / account_id，**绝不能提交** |
| `migrations/*.sql` | D1 表结构，10 个文件（0010 是自己加的 custom_html） |
| `next.config.mjs` | 已加 `typescript.ignoreBuildErrors` + `eslint.ignoreDuringBuilds` + `tsconfigPath: tsconfig.next.json` |
| `tsconfig.json` | 默认（含 worker-configuration.d.ts，供编辑器/typecheck） |
| `tsconfig.next.json` | 构建专用（排除 582KB 的 worker-configuration.d.ts，否则 build 从 2min 拖到 12min） |

## 用户自己提的定制（都已在线上）

1. **后台「设置 → 常规 → 自定义 HTML 注入」** —— 用户的核心诉求：*"我要自己能加浮窗，不想每次都让你 rebuild"*。
   - 迁移 `0010_custom_html.sql` 给 `site_config` 加 `custom_html TEXT`
   - 组件 `src/components/public/custom-html-inject.tsx`：插入 HTML 并**手动重挂 `<script>`**（innerHTML 不会执行脚本）
   - 上限 20000 字符；只有 SUPER_ADMIN/ADMIN 能保存（"管理员信任自己"）
   - 实际用途：右下角"AI风月"悬浮广告（带手动关闭按钮、手机端图更小）
   - ⚠️ 这是有意的"存储型 XSS 能力"，别当漏洞修掉
2. **详情页宽度锁 1200px**：`globals.css` 里 `.post-page .container{max-width:1200px!important}`，
   在 `src/app/post/[id]/page.tsx` 三个分支根元素加 `post-page` 类。菜单/页尾在 SiteShell 外层，天然不受影响。
3. **资源失效反馈 500 修复**：`api/public/downloads/[id]/report` 的 INSERT 有 8 个占位符却只 bind 7 个且顺序错位。
4. **注册/初始化误报 409 修复**：D1 的 `meta.changes` 会把触发器引起的变更累加（INSERT users 返回 3），
   代码里 `=== 1` 永远为 false → 改成 `(changes ?? 0) > 0` / `=== 0`。**以后写 D1 判断都别用 `=== 1`**。
5. 三个表单（登录/注册/找回）的发码倒计时 `setInterval` 加了 `useRef` + 卸载清理。
6. `ANALYTICS` binding 已删除（该 CF 账号没启用 Analytics Engine，API 报 10089），代码里改成可选类型 + `if (!dataset) return`。

## 现在的状态（2026-11-02 盘点）

- git 只有 1 个提交（上游初始版），**19 个文件改动未提交**，另有 4 个未跟踪的新文件：
  `migrations/0010_custom_html.sql`、`src/components/public/custom-html-inject.tsx`、`CODE_REVIEW_REPORT.md`、`tsconfig.next.json`
- 可清的杂物：`post4_check.html`（调试抓的 NSFW 404 页面）、`package-lock.json`（npm 留下的，跟 pnpm-lock 并存）、
  `tsconfig.tsbuildinfo`、`worker-configuration.d.ts`（这两个是生成物，别删前者、后者可再生）、`.next.bak_*` 若有（709MB 旧缓存）
- `CODE_REVIEW_REPORT.md`：2026-08-28 做的一次全项目代码审查，**问题清单还没开始修**
  （最重的是：`public/links/inspect` 未授权 SSRF、NSFW 门控服务端没强制、Steam HTML 存储型 XSS、评论树删除依赖级联）

## 🔴 安全红线

- 2026-08-23 部署时，**CF API Token 曾在对话里明文出现过**（`cfat_kZ744…`）。用完必须去
  `dash.cloudflare.com → My Profile → API Tokens` 吊销重发。**新 token 只走环境变量，不进任何文件、不进聊天。**
- `wrangler.jsonc` 里有 account_id / D1 ID / KV ID —— 已在 gitignore，推送前确认没被加进去。

## 和 EdgeOne 的关系（2026-11-02 讨论过）

结论：**搬不到 EdgeOne Pages（现名 EdgeOne Makers）**，因为它没有 D1/R2/KV 的对应物（只有 KV+Blob 各 1GB，
且 Blob 明确说"不建议当图床/CDN"，也没有 SQL 数据库）。要搬得重写 259 处 SQL + 媒体层 + 邮件。
详见 `D:\ai项目\_recon\galgame-vip-workers-EdgeOne-迁移清单.md`。

如果哪天真要"国内访问快"，更省事的路线不是 EdgeOne，而是**搬到 VPS 并写一个 D1→better-sqlite3 的薄适配层**
（SQL 一行不用改）。这一点别忘。


---

## 2026-11-02 首页网格重做（阿晨反馈"卡片大小不均、有空白行、排序乱"）

### 根因（三个真问题，不是"感觉"）
1. **卡片容器是 CSS multi-column（`columns-1 … 2xl:columns-5`），不是网格**。
   multi-column 的排列顺序是**先竖后横**：第 3 张会掉到第 1 列的第 2 行，用户看到的就是"顺序乱"。
   而且各列高度靠浏览器自动平衡 → 卡片高度不一致时就冒出参差空白。
   实测（1600 宽）：5 列、卡片高 326/342/348/364 四种、每行实际 5/2/1/1 张。
2. **排序 tie-break 用了 UUID**：`ORDER BY published_at DESC, post.id DESC`。
   站里 12 篇文章的 `published_at` 全是 `2026-08-28`（一次性导入），于是顺序完全由 UUID 决定
   → 接口返回 17,15,16,14,13,10,12,11,9，看上去就是乱的。
3. **卡片内部高度不固定**：标题 1 行 / 2 行，开发商名 1 行 / 2 行 → 同行卡片高度差 16–38px。

### 改了什么
| 文件 | 改动 |
| --- | --- |
| `src/components/public/masonry-grid.tsx` | multi-column → **CSS Grid**，`1 / sm:2 / lg:3 / xl:4`（桌面最多 4 列，5 列会把卡片压到 300px 以下） |
| `src/components/public/game-resource-card.tsx` | 标题 `min-h-[2.75rem]`（固定两行高）；信息格 value 改 `line-clamp-1`（开发商不换行） |
| `src/components/public/post-card.tsx` | GAME/NSFW 外层 `h-full`；PHOTO 封面改固定 `aspect-[3/4]`；ARTICLE 撑满 |
| `src/lib/content-repository.ts` | `postSortSql` 的 tie-break 改成 `numeric_id`（收录先后），不再用 UUID |
| `src/lib/layout/defaults.ts` | 分类展示 `perCategory` 默认 5 → 4（与 4 列对齐） |
| `src/components/public/post-list-styles.tsx` | 固定卡片网格去掉 `2xl:5`，与主网格一致 |
| `package.json` | `cf:build/cf:dev/cf:deploy` 全部加 `--dangerouslyUseUnsupportedNextVersion` |
| `部署.cmd`（新增） | 双击 = 检查登录 → 构建 → 部署 |

### ⚠️ 构建现在必须带兼容开关
Next 15.5.18 的官方支持期已过（2026-10），新装的 `@opennextjs/cloudflare` 会直接拒绝构建：
`ERROR Next.js version 15.5.18 is not supported`。加 `--dangerouslyUseUnsupportedNextVersion` 可继续构建（已验证通过）。
长期方案是升级 Next 16 + OpenNext，但那是另一个工程量。

### 还没做的（等阿晨决定）
- 后台「首页布局 → 分类展示」把"每类数量"从 5 改成 4（DB 里存的是 5，代码默认值改了不影响已存在的块）
- 页脚空：`footer` 支持页脚导航菜单 + 备案号，要在后台「外观 → 导航菜单（footer 位置）」和「设置 → 常规 → 备案号」里填
- 首页内容重复：最新发布 12 条里，ACG游戏 5 条、galgame 5 条几乎都是同一批游戏（整页只有 12 个不同游戏却出现 19 次）


---

## 2026-11-02 代码已进自己的仓库 + 准备走 Cloudflare Git 自动部署

### 仓库
- **https://github.com/narakawaichi/galgame-vip-workers**（**私有**，main 分支）
- 本地 remote：`origin` = 自己的仓库；`upstream` = DearLicy 原版（只读参考）
- GitHub 身份：本机 Git Credential Manager 里存着 `narakawaichi` 的 OAuth token（`gho_…`，scope: gist/repo/workflow）。
  **不要把这个 token 打印出来**，需要调用 API 时用 `git credential fill` 现取。

### 为了让 Cloudflare 能直接构建，特意改了三处
1. `wrangler.jsonc` 从 .gitignore 里放出来 → 进仓库（Workers Builds 必须读它）。里面只有 account_id / D1 ID / KV ID，**不是密钥**。
   ⚠️ 因此**不要把仓库改成公开**；要公开先把这些 ID 换占位符。
2. 删掉 `pnpm-lock.yaml` / `pnpm-workspace.yaml`，去掉 `package.json` 的 `packageManager` 字段 → 全项目统一走 npm
   （本机 pnpm 的 safe-delete 在 Windows 上必炸；而且 pnpm-workspace.yaml 里 `allowBuilds` 是占位文字，CI 的 pnpm install 会直接失败）。
3. `wrangler.jsonc` 里显式声明 `routes: [{ pattern: "steam.hoarfall.com", custom_domain: true }]`，
   这样从 Git 部署时域名不会掉。

### Cloudflare 里的接法（Workers Builds，不是 Pages）
- 位置：Workers & Pages → 选**已存在的** `galgame-vip-workers` → Settings → Build → 连接 Git 仓库
  （**不要用“创建项目/导入仓库”，那会新建一个 Worker，域名要重新绑**）
- 仓库 `narakawaichi/galgame-vip-workers`，分支 `main`，根目录留空
- 构建命令：`npm run cf:build`
- 部署命令：`npx wrangler deploy`
- 可选环境变量：`NODE_VERSION=22`
- Worker 上已有的 secrets（`SHIORI_JWT_SECRET` / `SHIORI_KMS_KEY`）重新部署不会丢
- 首次构建约 5–8 分钟（npm ci + next build + open-next）

### 注意
- CI 只负责构建+部署，**不会跑 D1 迁移**。以后加迁移要手动 `npm run db:apply:remote`。
- 本机 `npm ci --dry-run` 已验证锁文件与 package.json 同步（exit 0）。

### 2026-11-02 全站正文宽度统一 1200
- 阿晨原话：「把其他页面的宽度都和文章页的宽度调为一致」。
- 做法：`globals.css` 里把原来的 `.post-page .container` 提升为全局 `main .container { max-width: 1200px }`。
  **只命中 main 内部**，页头页尾仍是原来的宽（和文章页现在的观感一致）。
- 连带：正文变窄后卡片网格从「最多 4 列」改成「最多 3 列」（`masonry-grid.tsx`），
  否则 1200 / 4 = 282px 会把封面压扁。3 列约 379px。
- 想改宽度只改 `globals.css` 那一个数字；改列数只改 `masonry-grid.tsx` 那一行。

## 游戏批量导入流程（2026-11-02 定型）

用户要把腾讯文档「steam游戏小全」（4653 个游戏，夸克网盘链接）搬进站点。踩过的坑与最终方案：

### 数据链路

1. **拉表**：`D:\资源站重要\cf-galgame\导入数据\fetch-sheet.mjs`（腾讯文档 MCP 直连，子表 `全部资源`）
2. **去重**：`dedupe.mjs` → 4806 条并成 4653 条（合并 153 组，规则=去版本号/括号/通用后缀后同基础名，留版本号最大）
3. **排序**：`sort-games.mjs` → `去重后-游戏优先.csv`（4098 个真游戏在前，555 个 MOD/合集包在后）
4. **配 Steam ID**：`match-all.mjs`（3 并发，断点续跑 `done.jsonl`）→ 命中 2318/4653 = 49.8%
   - 兜底：去尾部年份、去冒号副标题、逐级减词
   - **扩大关键词补救**：`match-expand.mjs` 再捞 169 个（截短到 8/6/5/4 字），总计 53.5%
   - **上限就在这**：Steam 中文名搜索索引里没有的游戏（锁区/下架/主机包/合集）怎么搜都是 0，连「传送门2」「暗黑血统3」都搜不到。换 `cc=US` 也一样。
5. **按 ID 抓详情**：`fetch-details.mjs` → `details.jsonl`（完整 appdetails：截图、视频、系统需求、语言、分类）
6. **生成 SQL**：`build-sql2.mjs`（用 details 的完整数据，含 `steam_raw_json` 里的截图/视频）
7. **导入**：`wrangler d1 execute galgame-vip --remote --file=xxx.sql`

### 必须知道的硬约束

- **D1 不接受 `BEGIN TRANSACTION`/`COMMIT`**：SQL 文件里写这两句直接报错，去掉即可。
- **`media_assets.r2_bucket` 是 NOT NULL**：外链图片必须写 `''`，不能写 NULL。
- **`q()` 把空字符串当 NULL**：生成 SQL 时字符串字段要显式 `"''"`。
- **小图标走 `game_posts.capsule_media_id`**（不是 header_media_id）；两个字段都要各自的 media 行。
- **卡片没有方形图标就不显示**（用户 2026-11-02 定）：Steam 只给横版海报，裁成 36×36 是半截字，难看，所以留空让标题顶到左边。
- **误匹配过滤**：Steam 名里含 DEMO/季票/原声/DLC/扩展包/支持者包 而源名没有 → 判「疑似错误」，不进导入。
  （真实踩到：阿凡达：潘多拉边境 → 季票；阿斯卡 → 怪猎的追加武器）
- **18+ 判定**：`required_age >= 18` 或 content_descriptors 含 Sexual Content/Nudity → `posts.nsfw=1`。
  游客访问详情页会 404（这是站点既有的隐藏逻辑，用户认可）。

### 现状

- 线上已导入 20 条（有 ID + 有详情的），编号从 18 开始
- 待导入：约 1300 个「有 ID 且有详情」的游戏，按 300 一批导
- AppID 对照表给用户手填：`导入数据\游戏AppID表.xlsx`（黄色格子=待填）
