/**
 * 可视化布局：块类型定义
 *
 * 设计原则：
 *   - 每种 type 对应一个 config 形状；style 是所有 type 共用的「容器样式」
 *   - 所有字段宽容地存进 Prisma Json，后端用 zod 校验后再写入
 *   - 前端 BlockRenderer 根据 type 分发到对应组件，并把 style 转成 inline style + className
 *
 * 引入新 type 的步骤：
 *   1. 在 LayoutBlockType 加 enum
 *   2. 在 BlockConfigByType 加 config 形状
 *   3. 在 src/lib/layout/defaults.ts 加默认值
 *   4. 在 src/components/public/blocks 加渲染组件并在 block-renderer 中映射
 *   5. 在后台编辑器 src/app/admin/(panel)/appearance/layout/* 加字段表单
 */

export type LayoutBlockType =
  | 'HERO'
  | 'CATEGORY_SHOWCASE'
  | 'RECENT_POSTS'
  | 'ANNOUNCEMENT'
  | 'SLIDESHOW'
  | 'CTA'
  | 'CUSTOM_HTML';

/** 类型元信息：在后台「+ 新增块」面板里展示 */
export interface BlockTypeMeta {
  type: LayoutBlockType;
  label: string;
  description: string;
  /** lucide 图标名（在客户端 admin 面板里查表） */
  icon: string;
}

export const BLOCK_TYPE_META: BlockTypeMeta[] = [
  {
    type: 'HERO',
    label: '横幅 Hero',
    description: '页面顶部主视觉区，居中标题 + 嵌入式搜索 + 热门词',
    icon: 'Sparkles',
  },
  {
    type: 'CATEGORY_SHOWCASE',
    label: '分类展示',
    description: '分类的最新若干篇，可选列表 / 卡片 / 瀑布流 / 主图样式',
    icon: 'Folder',
  },
  {
    type: 'RECENT_POSTS',
    label: '最新发布',
    description: '跨分类最新文章，支持 Ajax 加载更多 / 数字翻页',
    icon: 'Newspaper',
  },
  {
    type: 'ANNOUNCEMENT',
    label: '公告',
    description: '预设样式公告条（提示 / 成功 / 警告 / 错误）',
    icon: 'Megaphone',
  },
  {
    type: 'SLIDESHOW',
    label: '幻灯片',
    description: '多张图轮播；可手动配置或自动从精选/置顶/最新文章拉取',
    icon: 'GalleryHorizontal',
  },
  {
    type: 'CTA',
    label: '行动召唤',
    description: '居中标题 + 描述 + 按钮，支持背景图（在「样式」中设置）',
    icon: 'Megaphone',
  },
  {
    type: 'CUSTOM_HTML',
    label: '自定义 HTML',
    description: '直接注入 HTML（仅 SUPER_ADMIN 可编辑，sanitize 后渲染）',
    icon: 'Code',
  },
];

// ────────────────────────────────────────────────
// 通用样式
// ────────────────────────────────────────────────

export interface BlockStyle {
  /** 内容容器最大宽度 */
  containerWidth: 'narrow' | 'normal' | 'wide' | 'full';
  /** 背景类型 */
  bgKind: 'none' | 'solid' | 'gradient' | 'image';
  /** 纯色 / 渐变起始色 */
  bgColor: string | null;
  /** 渐变结束色（仅 bgKind=gradient 时） */
  bgGradientTo: string | null;
  /** 渐变方向（仅 gradient） */
  bgGradientDir: 'to-r' | 'to-br' | 'to-b' | 'to-bl';
  /** 背景图 URL（仅 image） */
  bgImageUrl: string | null;
  /** 背景图蒙层不透明度 0..100（仅 image，给文本可读性） */
  bgImageOverlay: number;
  /** 文本主色 */
  textColor: string | null;
  /** 文本对齐（影响 children 容器） */
  textAlign: 'left' | 'center' | 'right';
  /** 上下内边距 px */
  paddingY: number;
  /** 上下外边距 px */
  marginY: number;
  /** 圆角 px */
  borderRadius: number;
  /** 阴影预设 */
  shadow: 'none' | 'soft' | 'float';
}

// ────────────────────────────────────────────────
// 各类型 config
// ────────────────────────────────────────────────

export interface CtaButton {
  label: string;
  href: string;
  /** primary：主色填充按钮；否则玻璃态 */
  primary: boolean;
  /** lucide 图标名（可选） */
  icon: string | null;
}

/**
 * HERO（图中那种居中样式）：
 *   eyebrow（小标签）→ title（主标题）→ subtitle（副标题）→ search 框 → 热门词 chips
 *   不再放按钮组（用户明确要求移除）
 */
export interface HeroConfig {
  eyebrow: string;
  title: string;
  subtitle: string;
  height: 'normal' | 'tall';
  themeColor: string | null;
  /** 背景图（不指定则继承 SiteConfig.homeBgUrl） */
  bgUrl: string | null;
  /** 是否在 hero 中显示搜索框 */
  searchEnabled: boolean;
  /** 搜索框占位文案 */
  searchPlaceholder: string;
  /** 是否显示热门关键词 chips（搜索框下方） */
  showHotKeywords: boolean;
  /**
   * 手动配置的热门词；为空时 BlockHero 自动从最热标签拉取
   * 留空数组（[]）表示「自动」，此时若 showHotKeywords=true 才会显示
   */
  hotKeywords: string[];
}

/** 分类展示 4 种显示样式 */
export type CategoryShowcaseDisplay = 'masonry' | 'fixed-card' | 'list' | 'photo';

export interface CategoryShowcaseConfig {
  /** 指定分类 slug，留空则按文章数自动选 Top */
  categorySlug: string | null;
  /** 自动模式下展示几个分类 */
  autoCount: number;
  /** 每个分类展示几篇 */
  perCategory: number;
  /** 是否显示 「查看全部 X 篇」按钮 */
  showMoreLink: boolean;
  /** 列表展示样式 */
  displayStyle: CategoryShowcaseDisplay;
}

export interface RecentPostsConfig {
  title: string;
  description: string;
  limit: number;
  /** 限定分类（slug）；留空表示跨分类 */
  categorySlug: string | null;
  /** 限定标签（slug）；留空不限制 */
  tagSlug: string | null;
  /** 限定文章类型 */
  type: 'ALL' | 'ARTICLE' | 'GAME' | 'PHOTO';
  showMoreLink: boolean;
  moreHref: string;
  /**
   * 翻页方式：
   *   - none：只显示首页 limit 条，不翻页
   *   - ajax：显示「加载更多」按钮，点击后 fetch 下一页（无刷新）
   *   - numeric：显示数字翻页器（页码点击 SPA 跳转）
   */
  pagination: 'none' | 'ajax' | 'numeric';
  /** 每页数量（仅 ajax / numeric 模式下作为分页粒度；不影响 limit） */
  pageSize: number;
}

/** 公告样式预设（与 ANNOUNCEMENT 块绑定） */
export type AnnouncementVariant = 'info' | 'success' | 'warning' | 'error' | 'tip';

export interface AnnouncementConfig {
  variant: AnnouncementVariant;
  title: string;
  /** 富文本 HTML（已 sanitize） */
  body: string;
  /** lucide 图标名（可选；留空使用 variant 默认图标） */
  icon: string | null;
  /** 是否可关闭（用户在 localStorage 记忆，下次进入不再显示） */
  dismissible: boolean;
}

/** 单条幻灯片（手动模式） */
export interface SlideItem {
  imageUrl: string;
  title: string;
  subtitle: string;
  /** 点击跳转 URL，留空则不可点击 */
  href: string | null;
}

/**
 * 幻灯片配置：
 *   - source='manual'：使用 slides[] 中的内容
 *   - source='posts'：自动从最新/置顶/精选文章拉取作为幻灯片
 */
export interface SlideshowConfig {
  source: 'manual' | 'posts';
  slides: SlideItem[];
  /** 自动模式下从哪儿来的文章 */
  postsFilter: 'latest' | 'pinned';
  /** 自动模式下取多少条 */
  postsLimit: number;
  /** 自动模式下文章类型 */
  postsType: 'ALL' | 'ARTICLE' | 'GAME' | 'PHOTO';
  /** 横纵比 */
  aspectRatio: '21/9' | '16/9' | '4/3' | '1/1';
  /** 是否自动轮播 */
  autoplay: boolean;
  /** 轮播间隔 ms */
  intervalMs: number;
}

export interface CtaConfig {
  title: string;
  description: string;
  buttons: CtaButton[];
}

export interface CustomHtmlConfig {
  /** 原始 HTML，由后端 sanitize（白名单宽松） */
  html: string;
}

// ────────────────────────────────────────────────
// type → config 映射
// ────────────────────────────────────────────────

export interface BlockConfigByType {
  HERO: HeroConfig;
  CATEGORY_SHOWCASE: CategoryShowcaseConfig;
  RECENT_POSTS: RecentPostsConfig;
  ANNOUNCEMENT: AnnouncementConfig;
  SLIDESHOW: SlideshowConfig;
  CTA: CtaConfig;
  CUSTOM_HTML: CustomHtmlConfig;
}

/** 单个布局块（前后端通用 DTO） */
export interface LayoutBlockDTO<T extends LayoutBlockType = LayoutBlockType> {
  id: string;
  scope: string;
  type: T;
  sort: number;
  enabled: boolean;
  config: BlockConfigByType[T];
  style: BlockStyle;
}
