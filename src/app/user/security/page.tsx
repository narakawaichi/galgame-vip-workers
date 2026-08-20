import { ShieldAlert } from 'lucide-react';
import { SecurityClient } from './security-client';
import { getCurrentUser } from '@/lib/auth/session';

export const metadata = { title: '账户安全' };

/**
 * 用户中心 · 账户安全
 *
 *  集中所有"账号准入"相关动作：
 *    - 修改密码（邮箱验证码 + 新密码）
 *    - 修改邮箱（旧邮箱验证码 + 新邮箱）
 *    - 第三方登录绑定（Steam / Discord，自动隐藏未启用的 provider）
 *
 *  mustChangePwd 强制改密走这页（layout 白名单更新）
 */
export default async function SecurityPage(props: { searchParams?: Promise<{ force?: string }> }) {
  const searchParams = await props.searchParams;
  const me = await getCurrentUser();
  if (!me) return null;

  const showForceBanner = searchParams?.force === '1' || me.mustChangePwd;

  return (
    <div className="space-y-4">
      {showForceBanner && (
        <div className="rounded-2xl border border-amber-300/40 bg-amber-50/60 p-4 dark:bg-amber-500/10">
          <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-amber-800 dark:text-amber-200">
            <ShieldAlert className="h-4 w-4" />
            请先修改默认密码
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-amber-900/80 dark:text-amber-100/80">
            管理员重置过你的密码或这是初始密码。修改完成前，用户中心其它页面将无法访问。
            请在下方「修改密码」表单完成更新。
          </p>
        </div>
      )}
      <SecurityClient
        initial={{
          username: me.username,
          email: me.email,
        }}
      />
    </div>
  );
}
