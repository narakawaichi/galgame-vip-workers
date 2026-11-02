/**
 * 各类型的默认 config / 通用 style 默认值
 *
 * 修改前请确保已同步更新 types.ts 与 validators.ts。
 * 后台「+ 新增块」时会复制对应 type 的默认 config 进数据库。
 */
import type { BlockConfigByType, BlockStyle, LayoutBlockType } from './types';

export const DEFAULT_BLOCK_STYLE: BlockStyle = {
  containerWidth: 'normal',
  bgKind: 'none',
  bgColor: null,
  bgGradientTo: null,
  bgGradientDir: 'to-r',
  bgImageUrl: null,
  bgImageOverlay: 35,
  textColor: null,
  textAlign: 'left',
  paddingY: 40,
  marginY: 0,
  borderRadius: 0,
  shadow: 'none',
};

export const DEFAULT_BLOCK_CONFIG: { [K in LayoutBlockType]: BlockConfigByType[K] } = {
  HERO: {
    eyebrow: '',
    title: '',
    subtitle: '',
    height: 'normal',
    themeColor: null,
    bgUrl: null,
    searchEnabled: true,
    searchPlaceholder: '开启精彩探索',
    showHotKeywords: true,
    hotKeywords: [],
  },

  CATEGORY_SHOWCASE: {
    categorySlug: null,
    autoCount: 5,
    // 每类展示数量：与卡片网格的桌面 4 列对齐，4 个正好铺满一行（5 个会剩下孤零零 1 个）
    perCategory: 4,
    showMoreLink: true,
    displayStyle: 'masonry',
  },

  RECENT_POSTS: {
    title: '最新发布',
    description: '跨分类按发布时间倒序',
    limit: 12,
    categorySlug: null,
    tagSlug: null,
    type: 'ALL',
    showMoreLink: true,
    moreHref: '/search',
    pagination: 'none',
    pageSize: 12,
  },

  ANNOUNCEMENT: {
    variant: 'info',
    title: '公告',
    body: '<p>这里是公告内容，可在后台「首页布局」编辑。</p>',
    icon: null,
    dismissible: false,
  },

  SLIDESHOW: {
    source: 'posts',
    slides: [],
    postsFilter: 'pinned',
    postsLimit: 5,
    postsType: 'ALL',
    aspectRatio: '21/9',
    autoplay: true,
    intervalMs: 5000,
  },

  CTA: {
    title: '加入我们',
    description: '一句话说清楚为什么用户要点击。',
    buttons: [
      { label: '立即注册', href: '/register', primary: true, icon: null },
      { label: '浏览游戏', href: '/games', primary: false, icon: null },
    ],
  },

  CUSTOM_HTML: {
    html: '<div>自定义 HTML 内容</div>',
  },
};

/** CTA 块默认样式：自带渐变背景 + 居中 + 上下大间距，作为视觉强块 */
export const DEFAULT_CTA_STYLE: BlockStyle = {
  ...DEFAULT_BLOCK_STYLE,
  containerWidth: 'narrow',
  bgKind: 'gradient',
  bgColor: '#7D66BE',
  bgGradientTo: '#FF8FAB',
  bgGradientDir: 'to-br',
  textColor: '#ffffff',
  textAlign: 'center',
  paddingY: 80,
  borderRadius: 24,
  shadow: 'float',
};

/** ANNOUNCEMENT 块默认样式：贴近内容、内边距小 */
export const DEFAULT_ANNOUNCEMENT_STYLE: BlockStyle = {
  ...DEFAULT_BLOCK_STYLE,
  paddingY: 8,
  marginY: 8,
};

/** SLIDESHOW 块默认样式：上下留间距，无背景（图自身就是视觉） */
export const DEFAULT_SLIDESHOW_STYLE: BlockStyle = {
  ...DEFAULT_BLOCK_STYLE,
  paddingY: 24,
};

/** HERO 默认样式：完全占据容器，自身处理留白 */
export const DEFAULT_HERO_STYLE: BlockStyle = {
  ...DEFAULT_BLOCK_STYLE,
  paddingY: 0,
  marginY: 0,
  containerWidth: 'full',
};
