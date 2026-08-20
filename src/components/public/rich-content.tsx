import { sanitizeRichHtml } from '@/lib/sanitize';
import { cn } from '@/lib/utils';

/**
 * 前台公告 / 富文本字段渲染：服务端 sanitize 后再注入
 * 兼容旧的纯文本（无 HTML 标签时按 whitespace-pre-wrap 渲染）
 */
export function RichContent({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  if (!html?.trim()) return null;

  const looksHtml = /<[a-zA-Z][^>]*>/.test(html);
  if (!looksHtml) {
    return (
      <div className={cn('whitespace-pre-wrap break-words text-sm leading-relaxed', className)}>
        {html}
      </div>
    );
  }

  const safe = sanitizeRichHtml(html);
  return (
    <div
      className={cn(
        'prose prose-sm max-w-none break-words leading-relaxed text-foreground/85 dark:prose-invert',
        'prose-headings:font-display prose-headings:text-foreground',
        'prose-a:text-primary hover:prose-a:underline',
        'prose-code:rounded prose-code:bg-foreground/8 prose-code:px-1 prose-code:py-0.5 prose-code:text-[0.9em] prose-code:before:content-none prose-code:after:content-none',
        'prose-blockquote:border-l-primary prose-blockquote:not-italic',
        className,
      )}
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
}
