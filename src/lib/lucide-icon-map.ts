/**
 * Lucide 图标字符串 → 组件解析器。
 *
 * 用途：后台配置菜单 / 底部栏 / 分类 等的 icon 字段填入字符串（如 "home"、"heart"），
 * 前台按本表查到对应 lucide-react 组件用于渲染。
 *
 * 选择策略：
 *   - tree-shaking 友好：只 import 此处声明的一组常用图标，而不是 lucide 全量
 *   - kebab-case 作为主键（跟后台填写习惯一致），同时兼容 camelCase / PascalCase
 *   - 未识别返回 fallback `Hash`（井号占位，视觉不突兀）
 *
 * 扩展方式：在本文件加 import + 登记到 MAP 即可，后台管理页 ICON_HINT_LIST 同步追加。
 */
import {
  Home,
  Heart,
  MessageSquare,
  Bell,
  Search,
  User,
  Users,
  Settings,
  Compass,
  FileText,
  Image as ImageIcon,
  Folder,
  FolderOpen,
  Tag,
  Hash,
  Star,
  Bookmark,
  Share2,
  Download,
  Upload,
  Camera,
  Gamepad2,
  Trophy,
  Gift,
  Sparkles,
  Plus,
  Menu,
  Grid3x3,
  LayoutGrid,
  List,
  Link as LinkIcon,
  Calendar,
  Clock,
  Mail,
  Phone,
  Globe,
  Map,
  Rss,
  ShoppingBag,
  Coffee,
  Book,
  BookOpen,
  Film,
  Music,
  Headphones,
  Video,
  PlayCircle,
  ShieldCheck,
  LogIn,
  LogOut,
  Info,
  HelpCircle,
  type LucideIcon,
} from 'lucide-react';

/** 白名单：kebab-case / PascalCase / camelCase 都能命中 */
const RAW_MAP: Record<string, LucideIcon> = {
  home: Home,
  heart: Heart,
  'message-square': MessageSquare,
  bell: Bell,
  search: Search,
  user: User,
  users: Users,
  settings: Settings,
  compass: Compass,
  'file-text': FileText,
  image: ImageIcon,
  folder: Folder,
  'folder-open': FolderOpen,
  tag: Tag,
  hash: Hash,
  star: Star,
  bookmark: Bookmark,
  share: Share2,
  download: Download,
  upload: Upload,
  camera: Camera,
  gamepad: Gamepad2,
  'gamepad-2': Gamepad2,
  trophy: Trophy,
  gift: Gift,
  sparkles: Sparkles,
  plus: Plus,
  menu: Menu,
  grid: Grid3x3,
  'grid-3x3': Grid3x3,
  'layout-grid': LayoutGrid,
  list: List,
  link: LinkIcon,
  calendar: Calendar,
  clock: Clock,
  mail: Mail,
  phone: Phone,
  globe: Globe,
  map: Map,
  rss: Rss,
  'shopping-bag': ShoppingBag,
  coffee: Coffee,
  book: Book,
  'book-open': BookOpen,
  film: Film,
  music: Music,
  headphones: Headphones,
  video: Video,
  'play-circle': PlayCircle,
  'shield-check': ShieldCheck,
  'log-in': LogIn,
  'log-out': LogOut,
  info: Info,
  'help-circle': HelpCircle,
};

/** 标准化键名：剥掉空格/下划线，统一小写连字符 */
function normalize(key: string): string {
  return (
    key
      .trim()
      // camelCase / PascalCase → kebab-case
      .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
      .replace(/[\s_]+/g, '-')
      .toLowerCase()
  );
}

/**
 * 查找图标组件。未找到时返回 fallback。
 *
 * @param name   后台填写的图标名，可为 null/空；
 *               支持 "home" / "Home" / "home_page" / "homePage" 等多种书写。
 * @param fallback 未命中时的占位，默认 Hash。
 */
export function resolveLucideIcon(
  name: string | null | undefined,
  fallback: LucideIcon = Hash,
): LucideIcon {
  if (!name) return fallback;
  return RAW_MAP[normalize(name)] ?? fallback;
}

/** 供后台表单作"可选图标"展示的列表 */
export const LUCIDE_ICON_HINTS: readonly string[] = Object.freeze(Object.keys(RAW_MAP).sort());
