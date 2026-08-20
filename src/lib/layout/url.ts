/**
 * 布局块通用的 URL 校验
 *
 * 与后端 `validators.ts` 中 `urlOrPathOrEmpty` 保持一致：
 *   - 空字符串视为「未填写」
 *   - 必须是绝对 URL（http:// 或 https://）或以 / 开头的站内路径
 *   - hash 链接（#xxx）和裸路径（path）都会被视为非法
 *
 * 用于前端表单实时校验：在用户离开输入框时给出红色提示，避免保存时才报错。
 */
export const URL_HINT = '需为绝对 URL（http(s)://...）或以 / 开头的站内路径';

export function isValidLinkHref(value: string): boolean {
  if (!value) return true; // 空 = 未填，单独处理
  if (/^https?:\/\//.test(value)) return true;
  if (/^\/[^\s]*$/.test(value)) return true;
  return false;
}
