import type { CurrentUser } from '@/lib/auth/session';
import type { ViewerNsfw } from '@/components/public/post-card';

/**
 * 由当前会话用户推导 NSFW 访客状态：
 *
 *  - 未登录 → `guest`：列表查询应过滤 `where.nsfw = false`，文章详情应 404
 *  - 登录但 `allowNsfw=false` → `restricted`：列表保留 NSFW 卡片但前端蒙板提示去用户中心开启
 *  - 登录且 `allowNsfw=true` → `allowed`：正常显示
 */
export function resolveViewerNsfw(user: CurrentUser | null): ViewerNsfw {
  if (!user) return 'guest';
  return user.allowNsfw ? 'allowed' : 'restricted';
}

/**
 * 当前 viewer 是否「允许 NSFW 卡片在列表中出现」。
 *
 * 仅游客需要在 SQL 里整体过滤；restricted 状态保留卡片让用户能看到并去开启。
 */
export function listShouldHideNsfw(viewer: ViewerNsfw): boolean {
  return viewer === 'guest';
}

/**
 * 当前 viewer 是否「能完整访问 NSFW 文章详情」。
 *
 * 文章详情比卡片更严格 —— restricted 也不能访问，必须去用户中心开启。
 */
export function viewerCanReadNsfw(viewer: ViewerNsfw): boolean {
  return viewer === 'allowed';
}
