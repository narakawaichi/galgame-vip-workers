import { getAdminSiteConfig } from '@/lib/site-admin';
import { AuthClient } from './auth-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '登录注册' };

/**
 * 设置 → 登录注册：
 *
 *  集成所有跟"用户能不能进、怎么进"相关的开关：
 *    - 账号：开放注册 / 邮箱验证码注册 / 邮箱验证码登录
 *    - 第三方登录：Steam OpenID
 *
 *  之前这些设置分散在「阅读与评论」、「第三方登录」两处，本次合并到一起，
 *  让 admin 在一个页面就能配置整套登录注册策略。
 */
export default async function SettingsAuthPage() {
  const cfg = await getAdminSiteConfig();
  return (
    <AuthClient
      initial={{
        enableRegister: cfg.enableRegister,
        enableEmailVerify: cfg.enableEmailVerify,
        enableEmailLogin: cfg.enableEmailLogin,
        steamLoginEnabled: cfg.steamLoginEnabled,
      }}
    />
  );
}
