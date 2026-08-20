import { sanitizePostHtml } from '@/lib/sanitize';
import type { CustomHtmlConfig } from '@/lib/layout/types';

/**
 * 自定义 HTML 块：管理员录入；写入与渲染时双 sanitize。
 * 与 RICH_TEXT 的差异是不强制 prose 包裹，给极客留出做完全自定义布局的空间。
 */
export function BlockCustomHtml({ config }: { config: CustomHtmlConfig }) {
  const html = sanitizePostHtml(config.html ?? '');
  if (!html.trim()) return null;
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
