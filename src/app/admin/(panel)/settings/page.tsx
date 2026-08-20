import { redirect } from 'next/navigation';

/**
 * /admin/settings 没有自身页面，访问时跳到第一个子页（常规）。
 * sidebar 的「设置」分组只是手风琴标题，不是独立路由。
 */
export default function SettingsIndex() {
  redirect('/admin/settings/general');
}
