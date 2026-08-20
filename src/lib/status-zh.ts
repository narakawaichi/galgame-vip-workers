/**
 * 后台 / 前台共用：枚举状态 → 中文标签 + 配色 class。
 */

export type CommentStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SPAM' | string;
export type PostStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'PUBLISHED'
  | 'PRIVATE'
  | 'TRASH'
  | 'PENDING'
  | string;
export type UserStatus = 'ACTIVE' | 'BANNED' | 'PENDING' | string;
export type UserRole = 'USER' | 'ADMIN' | 'SUPER_ADMIN' | string;

export interface StatusBadge {
  label: string;
  /** Tailwind classes for badge background/text */
  className: string;
}

export function commentStatusZh(s: CommentStatus): StatusBadge {
  switch (s) {
    case 'APPROVED':
      return { label: '已通过', className: 'bg-matcha-500/15 text-matcha-700' };
    case 'PENDING':
      return { label: '待审核', className: 'bg-amber-500/15 text-amber-700' };
    case 'REJECTED':
      return { label: '已拒绝', className: 'bg-destructive/15 text-destructive' };
    case 'SPAM':
      return { label: '垃圾评论', className: 'bg-destructive/20 text-destructive' };
    default:
      return { label: String(s), className: 'bg-foreground/10 text-foreground/65' };
  }
}

export function postStatusZh(s: PostStatus): StatusBadge {
  switch (s) {
    case 'PUBLISHED':
      return { label: '已发布', className: 'bg-matcha-500/15 text-matcha-700' };
    case 'SCHEDULED':
      return { label: '定时发布', className: 'bg-sky-500/15 text-sky-700' };
    case 'DRAFT':
      return { label: '草稿', className: 'bg-foreground/10 text-foreground/65' };
    case 'PRIVATE':
      return { label: '私密', className: 'bg-fuji-500/15 text-fuji-700' };
    case 'TRASH':
      return { label: '回收站', className: 'bg-destructive/15 text-destructive' };
    case 'PENDING':
      return { label: '待审核', className: 'bg-amber-500/15 text-amber-700' };
    default:
      return { label: String(s), className: 'bg-foreground/10 text-foreground/65' };
  }
}

export function userStatusZh(s: UserStatus): StatusBadge {
  switch (s) {
    case 'ACTIVE':
      return { label: '正常', className: 'bg-matcha-500/15 text-matcha-700' };
    case 'BANNED':
      return { label: '已封禁', className: 'bg-destructive/15 text-destructive' };
    case 'PENDING':
      return { label: '待激活', className: 'bg-amber-500/15 text-amber-700' };
    default:
      return { label: String(s), className: 'bg-foreground/10 text-foreground/65' };
  }
}

export function userRoleZh(role: UserRole): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '超级管理员';
    case 'ADMIN':
      return '管理员';
    case 'USER':
      return '普通用户';
    default:
      return String(role);
  }
}

export function postTypeZh(type: string): string {
  switch (type) {
    case 'ARTICLE':
      return '文章';
    case 'GAME':
      return '游戏';
    case 'PHOTO':
      return '图片';
    default:
      return String(type);
  }
}

export function auditActionZh(action: string): string {
  const labels: Record<string, string> = {
    'auth.login': '登录后台',
    'auth.logout': '退出登录',
    'auth.password.change': '修改密码',
    'post.create': '创建文章',
    'post.update': '更新文章',
    'post.delete': '删除文章',
    'page.create': '创建页面',
    'page.update': '更新页面',
    'page.delete': '删除页面',
    'comment.update': '更新评论',
    'comment.delete': '删除评论',
    'user.create': '创建用户',
    'user.update': '更新用户',
    'user.delete': '删除用户',
    'media.upload': '上传媒体',
    'media.delete': '删除媒体',
    'settings.update': '更新设置',
  };
  return labels[action] ?? action;
}
