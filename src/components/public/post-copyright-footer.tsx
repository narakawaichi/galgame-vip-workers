import Link from 'next/link';
import { Copyright, Link2 } from 'lucide-react';

/**
 * 文章页底部「版权 / 署名」块。
 *
 * 设计目的：
 *   - 公开转载时附带原文链接，便于回流 + 防止内容被空降盗用时无据可查
 *   - 默认采用 CC BY-NC 4.0（保留署名 + 非商业用途）协议
 *
 * 实现要点：
 *   - 纯展示组件，不依赖 client 状态；可被 server / client 都引用
 *   - 链接是站点绝对 URL（base + /[id].html），通过 props 注入；本组件不查 env
 *   - 若想去掉版权块，调用方不渲染本组件即可
 *
 * 后续如果希望站长可自定义文案 / 协议链接，只需要在 SiteConfig 加
 * `postCopyrightHtml: String?` 字段，由调用方传 `customHtml` 进来即可
 */
export function PostCopyrightFooter({
  postUrl,
  authorName,
  siteName,
  customHtml,
}: {
  /** 文章绝对 URL，例如 https://example.com/123.html */
  postUrl: string;
  /** 文章作者展示名 */
  authorName: string;
  /** 站点名（出现在「转载请保留 ... ✕ 站点」中） */
  siteName: string;
  /** 自定义 HTML（留空走默认 CC BY-NC 4.0 模板） */
  customHtml?: string | null;
}) {
  if (customHtml && customHtml.trim().length > 0) {
    return (
      <aside
        className="mt-8 rounded-2xl border border-border/40 bg-muted/20 p-4 text-[12px] leading-relaxed text-foreground/65"
        // 站长自定义 HTML：调用方应保证已通过相同的 sanitize 流水线
        dangerouslySetInnerHTML={{ __html: customHtml }}
      />
    );
  }

  return (
    <aside className="mt-8 rounded-2xl border border-border/40 bg-muted/20 p-4 text-[12px] leading-relaxed text-foreground/65">
      <h3 className="inline-flex items-center gap-1.5 font-display text-[13px] font-semibold text-foreground/85">
        <Copyright className="h-3.5 w-3.5" />
        版权声明
      </h3>
      <p className="mt-1.5">
        本作品采用{' '}
        <a
          href="https://creativecommons.org/licenses/by-nc/4.0/deed.zh"
          target="_blank"
          rel="noopener noreferrer license"
          className="text-primary hover:underline"
        >
          知识共享署名-非商业性使用 4.0 国际许可协议
        </a>{' '}
        进行授权。
      </p>
      <p className="mt-1">
        转载请保留：作者 <strong className="text-foreground/85">{authorName}</strong> · 来源{' '}
        <strong className="text-foreground/85">{siteName}</strong> · 原文链接{' '}
        <Link
          href={postUrl}
          className="inline-flex items-center gap-0.5 break-all text-primary hover:underline"
        >
          <Link2 className="h-3 w-3 shrink-0" />
          {postUrl}
        </Link>
      </p>
    </aside>
  );
}
