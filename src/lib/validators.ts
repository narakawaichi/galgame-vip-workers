import { z } from 'zod';

// ────────────── 通用 ──────────────
export const slugSchema = z
  .string()
  .trim()
  .min(1, '标识不能为空')
  .max(100, '标识过长')
  .regex(/^[a-z0-9][a-z0-9-]*$/i, '标识只能包含字母数字和连字符');

export const idSchema = z.string().min(1, 'id 必填').max(64);

// ────────────── 用户认证 ──────────────
export const usernameSchema = z
  .string()
  .trim()
  .min(3, '用户名至少 3 位')
  .max(32, '用户名最多 32 位')
  .regex(/^[a-zA-Z0-9_-]+$/, '用户名仅支持字母、数字、下划线、连字符');

export const passwordSchema = z.string().min(6, '密码至少 6 位').max(128, '密码不能超过 128 位');

export const emailSchema = z.string().trim().toLowerCase().email('邮箱格式不正确').max(200);

export const codeSchema = z.string().regex(/^\d{6}$/, '请输入 6 位验证码');

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1, '昵称不能为空').max(40, '昵称过长').optional(),
  code: codeSchema.optional(),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, '用户名或邮箱必填').max(200),
  password: z.string().min(1, '密码必填'),
});

export const loginEmailSchema = z.object({
  email: emailSchema,
  code: codeSchema,
});

export const forgotSchema = z.object({
  email: emailSchema,
});

export const resetSchema = z.object({
  email: emailSchema,
  code: codeSchema,
  password: passwordSchema,
});

/**
 * 已登录用户修改密码 / 首次设置密码：
 *   - 不再要求原密码，统一走「向当前账号邮箱发送验证码」的方式确认本人
 *   - 兼容 OAuth 用户（无 passwordHash）首次设置密码
 *   - 前提：账号必须已绑定真实可达邮箱（占位 `*@oauth.<provider>.local` 不可用）
 */
export const changePasswordSchema = z.object({
  code: codeSchema,
  newPassword: passwordSchema,
});

/**
 * 已登录用户修改邮箱：
 *   - 验证码发送到「新邮箱」，确认用户对新邮箱的所有权
 *   - 后端拿到请求时再用 `consumeMailCode({ email: newEmail, purpose: 'CHANGE_EMAIL' })` 校验
 */
export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  code: codeSchema,
});

/**
 * URL / 站内相对路径校验器：
 *   - 允许绝对 http(s) URL（外链头像，例如 QQ 头像 `http://q.qlogo.cn/...`）
 *   - 允许 `/` 开头的同站相对路径（站内 /api/admin/media 上传后返回的 `/uploads/...`）
 *   - 拒绝 `//` 开头的协议相对 URL（避免 open-redirect / 跳协议风险）
 *   - 空串 → 视作 null
 */
const urlOrPath = z
  .string()
  .max(1024)
  .nullable()
  .optional()
  .transform((v) => (v === '' ? null : v))
  .refine(
    (v) => v == null || /^https?:\/\//i.test(v) || (v.startsWith('/') && !v.startsWith('//')),
    { message: '需为 http(s) URL 或 /开头的同站路径' },
  );

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  avatarUrl: urlOrPath,
  bannerUrl: urlOrPath,
  bio: z.string().max(500).nullable().optional(),
  allowNsfw: z.boolean().optional(),
});

// ────────────── 文章 ──────────────
export const postTypeSchema = z.enum(['ARTICLE', 'GAME', 'PHOTO']);
export const postStatusSchema = z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'PRIVATE', 'TRASH']);

const titleSchema = z.string().trim().min(1, '标题不能为空').max(200, '标题过长');
const contentHtmlSchema = z.string().max(2_000_000, '正文过长').default('');

/** 下载源类型：与 Prisma `DownloadKind` 枚举保持一致 */
export const downloadKindSchema = z.enum(['GAME', 'DLC', 'MOD', 'PATCH', 'OTHER']);

export const downloadLinkSchema = z.object({
  id: z.string().optional(),
  kind: downloadKindSchema.default('GAME'),
  label: z.string().trim().min(1).max(100),
  url: z.string().trim().min(1).max(2048),
  /** 网盘提取码（4~6 位） */
  password: z.string().max(100).nullable().optional(),
  /** 解压密码（压缩包密码，与提取码不同） */
  unzipPassword: z.string().max(100).nullable().optional(),
  size: z.string().max(50).nullable().optional(),
  note: z.string().max(2000).nullable().optional(),
  sort: z.number().int().min(0).max(9999).default(0),
});

export const gameMetaSchema = z.object({
  steamAppId: z.number().int().positive().nullable().optional(),
  developer: z.string().max(200).nullable().optional(),
  publisher: z.string().max(200).nullable().optional(),
  releaseDate: z.string().max(100).nullable().optional(),
  isFree: z.boolean().optional(),
  priceCurrent: z.string().max(50).nullable().optional(),
  priceOriginal: z.string().max(50).nullable().optional(),
  discountPercent: z.number().int().min(0).max(100).nullable().optional(),
  shortDescription: z.string().max(2000).nullable().optional(),
  aboutTheGame: z.string().max(200_000).nullable().optional(),
  pcRequirementsMin: z.string().max(20_000).nullable().optional(),
  pcRequirementsRec: z.string().max(20_000).nullable().optional(),
  supportedLangs: z.string().max(20_000).nullable().optional(),
  genres: z.string().max(20_000).nullable().optional(),
  categories: z.string().max(20_000).nullable().optional(),
  screenshots: z.string().max(200_000).nullable().optional(),
  movies: z.string().max(200_000).nullable().optional(),
  metacriticScore: z.number().int().min(0).max(100).nullable().optional(),
  metacriticUrl: z.string().max(500).nullable().optional(),
  headerImage: z.string().max(1024).nullable().optional(),
  capsuleImage: z.string().max(1024).nullable().optional(),
  background: z.string().max(1024).nullable().optional(),
  website: z.string().max(500).nullable().optional(),
  rawJson: z.string().max(2_000_000).nullable().optional(),
});

export const postUpsertSchema = z.object({
  type: postTypeSchema,
  status: postStatusSchema.default('DRAFT'),
  title: titleSchema,
  slug: slugSchema,
  excerpt: z.string().max(2000).nullable().optional(),
  contentHtml: contentHtmlSchema,
  coverUrl: z.string().max(1024).nullable().optional(),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDesc: z.string().max(500).nullable().optional(),
  seoKeywords: z.string().max(500).nullable().optional(),
  allowComment: z.boolean().default(true),
  pinned: z.boolean().default(false),
  nsfw: z.boolean().default(false),
  publishedAt: z.string().datetime().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  tagIds: z.array(z.string()).max(50).optional(),
  game: gameMetaSchema.nullable().optional(),
  // 下载源（GAME / PHOTO 共用）；不传 = 不动；空数组 = 清空
  downloads: z.array(downloadLinkSchema).max(50).optional(),
});

// ────────────── 独立页面（Page model） ──────────────
export const pageUpsertSchema = z.object({
  status: z.enum(['DRAFT', 'PUBLISHED', 'PRIVATE', 'TRASH']).default('DRAFT'),
  title: titleSchema,
  slug: slugSchema,
  excerpt: z.string().max(2000).nullable().optional(),
  contentHtml: contentHtmlSchema,
  coverUrl: z.string().max(1024).nullable().optional(),
  seoTitle: z.string().max(200).nullable().optional(),
  seoDesc: z.string().max(500).nullable().optional(),
  seoKeywords: z.string().max(500).nullable().optional(),
  publishedAt: z.string().datetime().nullable().optional(),
});

// ────────────── 分类 / 标签 ──────────────
export const categoryUpsertSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(100),
  type: postTypeSchema,
  description: z.string().max(2000).nullable().optional(),
  coverUrl: z.string().max(1024).nullable().optional(),
  parentId: z.string().nullable().optional(),
  sort: z.number().int().min(0).max(9999).default(0),
});

export const tagUpsertSchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(100),
});

// ────────────── 友情链接 ──────────────
const friendUrlSchema = z
  .string()
  .trim()
  .min(1, '站点地址不能为空')
  .max(1024, '站点地址过长')
  .refine((value) => /^https?:\/\//i.test(value), '站点地址必须是 http(s) URL');

const friendLogoUrlSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z
    .string()
    .trim()
    .max(1024)
    .nullable()
    .optional()
    .refine(
      (value) =>
        value == null ||
        /^https?:\/\//i.test(value) ||
        (value.startsWith('/') && !value.startsWith('//')),
      'Logo 需为 http(s) URL 或同站路径',
    ),
);

export const friendLinkUpsertSchema = z.object({
  name: z.string().trim().min(1, '站点名称不能为空').max(100),
  url: friendUrlSchema,
  logoUrl: friendLogoUrlSchema,
  description: z.string().max(2000).nullable().optional(),
  category: z.string().trim().max(50).default('友情链接'),
  email: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z.string().trim().email('邮箱格式不正确').max(200).nullable().optional(),
  ),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('APPROVED'),
  sort: z.number().int().min(0).max(9999).default(0),
  remark: z.string().max(2000).nullable().optional(),
});

export const friendLinkCategoryUpsertSchema = z.object({
  name: z.string().trim().min(1, '分类名称不能为空').max(100),
  description: z.string().max(500).nullable().optional(),
  sort: z.number().int().min(0).max(9999).default(0),
});

export const friendLinkApplySchema = friendLinkUpsertSchema
  .pick({ name: true, url: true, logoUrl: true, description: true, email: true })
  .extend({
    // Public applications always start in PENDING; status/sort cannot be supplied by clients.
    description: z.string().max(2000).nullable().optional(),
    category: z.string().trim().max(100).optional().default('友情链接'),
  });

// ────────────── 评论 ──────────────
export const commentCreateSchema = z.object({
  postId: idSchema,
  content: z.string().trim().min(1, '评论不能为空').max(2000),
  parentId: z.string().nullable().optional(),
});

export const commentModerateSchema = z.object({
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'SPAM']),
});

/** 公共评论自助更新（编辑内容 / 切换私密 / 置顶 / 驳回） */
export const commentUpdateSchema = z
  .object({
    content: z.string().trim().min(1).max(2000).optional(),
    isPrivate: z.boolean().optional(),
    pinned: z.boolean().optional(),
    status: z.enum(['APPROVED', 'REJECTED']).optional(),
  })
  .refine(
    (d) =>
      d.content !== undefined ||
      d.isPrivate !== undefined ||
      d.pinned !== undefined ||
      d.status !== undefined,
    { message: '至少修改一个字段' },
  );

// ────────────── 菜单 ──────────────
export const menuLocationSchema = z.enum(['PRIMARY', 'FOOTER', 'MOBILE', 'EXTRA']);

export const menuItemSchema = z.object({
  id: z.string().optional(),
  label: z.string().trim().min(1).max(100),
  url: z.string().trim().min(1).max(1024),
  target: z.enum(['_self', '_blank']).default('_self'),
  icon: z.string().max(50).nullable().optional(),
  parentId: z.string().nullable().optional(),
  sort: z.number().int().min(0).max(9999).default(0),
});

export const menuUpsertSchema = z.object({
  location: menuLocationSchema,
  name: z.string().trim().min(1).max(100),
  items: z.array(menuItemSchema).max(200),
});

// ────────────── 站点 / 外观 ──────────────
export const siteConfigUpdateSchema = z.object({
  siteName: z.string().trim().min(1).max(100).optional(),
  siteSubtitle: z.string().max(200).optional(),
  logoUrl: z.string().max(1024).nullable().optional(),
  faviconUrl: z.string().max(1024).nullable().optional(),
  homeBgUrl: z.string().max(1024).nullable().optional(),
  loginBgUrl: z.string().max(1024).nullable().optional(),
  themeColor: z.string().max(20).optional(),
  footerText: z.string().max(2000).nullable().optional(),
  customHtml: z.string().max(20000).nullable().optional(),
  icp: z.string().max(100).nullable().optional(),
  enableRegister: z.boolean().optional(),
  enableEmailVerify: z.boolean().optional(),
  enableEmailLogin: z.boolean().optional(),
  enableComment: z.boolean().optional(),
  commentNeedLogin: z.boolean().optional(),
  commentAuditMode: z.enum(['AUTO', 'MANUAL']).optional(),
  enableFriendApply: z.boolean().optional(),
  friendApplyNotice: z.string().max(2000).optional(),
  nsfwMode: z.enum(['BLUR', 'BLOCK', 'OFF']).optional(),
  publicPageSize: z.number().int().min(1).max(60).optional(),
  publicPaginationMode: z.enum(['LINK', 'AJAX']).optional(),
  seoTitle: z.string().max(200).optional(),
  seoDescription: z.string().max(500).optional(),
  seoKeywords: z.string().max(500).optional(),
  // 第三方快捷登录
  steamLoginEnabled: z.boolean().optional(),
  // 维护模式
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().max(2000).nullable().optional(),
});

// ────────────── Steam ──────────────
export const steamConfigUpdateSchema = z.object({
  apiKey: z.string().max(200).nullable().optional(),
  language: z.enum(['schinese', 'tchinese', 'english', 'japanese', 'korean']).optional(),
  countryCode: z
    .string()
    .regex(/^[A-Z]{2}$/, '需为 2 位大写国家代码')
    .optional(),
  cacheTtl: z
    .number()
    .int()
    .min(60)
    .max(7 * 86400)
    .optional(),
  pageSize: z.number().int().min(1).max(60).optional(),
  paginationMode: z.enum(['LINK', 'AJAX']).optional(),
});

export const steamFetchSchema = z.object({
  appId: z.number().int().positive(),
  language: z.string().max(20).optional(),
  countryCode: z.string().max(10).optional(),
});

// ────────────── 可视化布局 LayoutBlock ──────────────
// 共用 url：允许绝对 URL 或站内相对路径（/path 或 /path?x）；空字符串视为 null
const urlOrPathOrEmpty = z
  .string()
  .max(2048)
  .refine(
    (v) => v === '' || /^https?:\/\//.test(v) || /^\/[^\s]*$/.test(v),
    '需为绝对 URL 或以 / 开头的站内路径',
  );

const blockStyleSchema = z.object({
  containerWidth: z.enum(['narrow', 'normal', 'wide', 'full']),
  bgKind: z.enum(['none', 'solid', 'gradient', 'image']),
  bgColor: z.string().max(32).nullable(),
  bgGradientTo: z.string().max(32).nullable(),
  bgGradientDir: z.enum(['to-r', 'to-br', 'to-b', 'to-bl']),
  bgImageUrl: urlOrPathOrEmpty.nullable(),
  bgImageOverlay: z.number().int().min(0).max(100),
  textColor: z.string().max(32).nullable(),
  textAlign: z.enum(['left', 'center', 'right']),
  paddingY: z.number().int().min(0).max(200),
  marginY: z.number().int().min(0).max(200),
  borderRadius: z.number().int().min(0).max(48),
  shadow: z.enum(['none', 'soft', 'float']),
});

const ctaButtonSchema = z.object({
  label: z.string().min(1).max(60),
  href: urlOrPathOrEmpty,
  primary: z.boolean(),
  icon: z.string().max(40).nullable(),
});

// 各类型 config schema
const heroConfigSchema = z.object({
  eyebrow: z.string().max(120).default(''),
  title: z.string().max(300).default(''),
  subtitle: z.string().max(500).default(''),
  height: z.enum(['normal', 'tall']).default('normal'),
  themeColor: z.string().max(32).nullable(),
  bgUrl: urlOrPathOrEmpty.nullable(),
  searchEnabled: z.boolean().default(true),
  searchPlaceholder: z.string().max(80).default('开启精彩探索'),
  showHotKeywords: z.boolean().default(true),
  hotKeywords: z.array(z.string().min(1).max(40)).max(20).default([]),
});

const categoryShowcaseConfigSchema = z.object({
  categorySlug: z.string().max(100).nullable(),
  autoCount: z.number().int().min(1).max(20).default(5),
  perCategory: z.number().int().min(1).max(24).default(6),
  showMoreLink: z.boolean().default(true),
  displayStyle: z.enum(['masonry', 'fixed-card', 'list', 'photo']).default('masonry'),
});

const recentPostsConfigSchema = z.object({
  title: z.string().max(120).default('最新发布'),
  description: z.string().max(300).default(''),
  limit: z.number().int().min(1).max(48).default(12),
  categorySlug: z.string().max(100).nullable(),
  tagSlug: z.string().max(100).nullable(),
  type: z.enum(['ALL', 'ARTICLE', 'GAME', 'PHOTO']).default('ALL'),
  showMoreLink: z.boolean().default(true),
  moreHref: urlOrPathOrEmpty.default('/search'),
  pagination: z.enum(['none', 'ajax', 'numeric']).default('none'),
  pageSize: z.number().int().min(1).max(48).default(12),
});

const announcementConfigSchema = z.object({
  variant: z.enum(['info', 'success', 'warning', 'error', 'tip']).default('info'),
  title: z.string().max(200).default(''),
  // 长度限制 200KB；后端会经过 sanitize-html 再写入
  body: z.string().max(200_000).default(''),
  icon: z.string().max(40).nullable(),
  dismissible: z.boolean().default(false),
});

const slideItemSchema = z.object({
  imageUrl: urlOrPathOrEmpty,
  title: z.string().max(200).default(''),
  subtitle: z.string().max(300).default(''),
  href: urlOrPathOrEmpty.nullable(),
});

const slideshowConfigSchema = z.object({
  source: z.enum(['manual', 'posts']).default('posts'),
  slides: z.array(slideItemSchema).max(20).default([]),
  postsFilter: z.enum(['latest', 'pinned']).default('pinned'),
  postsLimit: z.number().int().min(1).max(20).default(5),
  postsType: z.enum(['ALL', 'ARTICLE', 'GAME', 'PHOTO']).default('ALL'),
  aspectRatio: z.enum(['21/9', '16/9', '4/3', '1/1']).default('21/9'),
  autoplay: z.boolean().default(true),
  intervalMs: z.number().int().min(1500).max(30_000).default(5000),
});

const ctaConfigSchema = z.object({
  title: z.string().max(200).default(''),
  description: z.string().max(500).default(''),
  buttons: z.array(ctaButtonSchema).max(6).default([]),
});

const customHtmlConfigSchema = z.object({
  // 200KB；SUPER_ADMIN 才能编辑，且后端 sanitize 时使用宽松白名单（保留 style/class/iframe[src]）
  html: z.string().max(200_000).default(''),
});

/** 单块写入：根据 type 选取对应 config schema */
export const layoutBlockUpsertSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('HERO'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: heroConfigSchema,
  }),
  z.object({
    type: z.literal('CATEGORY_SHOWCASE'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: categoryShowcaseConfigSchema,
  }),
  z.object({
    type: z.literal('RECENT_POSTS'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: recentPostsConfigSchema,
  }),
  z.object({
    type: z.literal('ANNOUNCEMENT'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: announcementConfigSchema,
  }),
  z.object({
    type: z.literal('SLIDESHOW'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: slideshowConfigSchema,
  }),
  z.object({
    type: z.literal('CTA'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: ctaConfigSchema,
  }),
  z.object({
    type: z.literal('CUSTOM_HTML'),
    enabled: z.boolean(),
    style: blockStyleSchema,
    config: customHtmlConfigSchema,
  }),
]);

/** 批量排序：[{id, sort}] */
export const layoutBlockSortSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        sort: z.number().int().min(0).max(10000),
      }),
    )
    .min(1)
    .max(100),
});

// ────────────── 用户管理（管理员） ──────────────
export const adminUserCreateSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(40),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'USER']).default('USER'),
});

export const adminUserUpdateSchema = z.object({
  displayName: z.string().trim().min(1).max(40).optional(),
  email: emailSchema.optional(),
  role: z.enum(['SUPER_ADMIN', 'ADMIN', 'USER']).optional(),
  status: z.enum(['ACTIVE', 'BANNED', 'PENDING']).optional(),
  password: passwordSchema.optional(),
  mustChangePwd: z.boolean().optional(),
  /// 管理员可直接编辑用户的个人资料字段（admin 编辑详情页用到）
  /// 头像 / 背景 URL 允许传 null 清空
  avatarUrl: z
    .string()
    .trim()
    .max(1024)
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  bannerUrl: z
    .string()
    .trim()
    .max(1024)
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  bio: z
    .string()
    .max(500)
    .nullable()
    .optional()
    .or(z.literal('').transform(() => null)),
  allowNsfw: z.boolean().optional(),
});
