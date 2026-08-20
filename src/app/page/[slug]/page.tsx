import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Calendar, FileText, User as UserIcon } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';
import { PageHero } from '@/components/public/page-hero';
import { getSitePublic } from '@/lib/site';
import { authorUrl } from '@/lib/url';
import { RichVideoEnhancer } from '@/components/public/rich-video-enhancer';
import { findPublishedPage } from '@/lib/pages-menus-repository';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata(props: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  const [page, site] = await Promise.all([findPublishedPage(params.slug), getSitePublic()]);
  return metadataFromSeo(
    resolvePageSeo(site, {
      title: page?.title ?? '页面不存在',
      seoTitle: page?.seoTitle,
      seoDescription: page?.seoDesc,
      seoKeywords: page?.seoKeywords,
    }),
  );
}

/**
 * 独立页面详情：/page/[slug]
 *
 * 与 Post 不同：
 * - slug 由用户自定义，作为 URL 唯一标识
 * - 没有分类 / 标签 / 互动；通常用于「关于我」「使用说明」等长青静态内容
 * - 评论由 allowComment 控制
 */
export default async function PageDetailPage(props: { params: Promise<{ slug: string }> }) {
  const params = await props.params;
  const page = await findPublishedPage(params.slug);
  if (!page) notFound();

  const site = await getSitePublic();

  return (
    <SiteShell>
      <PageHero
        eyebrow="PAGE · 独立页面"
        icon={<FileText className="h-3.5 w-3.5" />}
        title={page.title}
        subtitle={page.excerpt || undefined}
        themeColor={site.themeColor}
        bgUrl={page.coverUrl}
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-foreground/65">
          <a
            href={authorUrl(page.author.username)}
            className="inline-flex items-center gap-1 hover:text-primary"
          >
            <UserIcon className="h-3 w-3" />
            {page.author.displayName}
          </a>
          {page.publishedAt && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(page.publishedAt).toLocaleDateString('zh-CN')}
            </span>
          )}
        </div>
      </PageHero>

      <article className="container py-8 sm:py-10">
        <div
          id={`page-content-${page.id}`}
          className="prose prose-base mx-auto max-w-3xl dark:prose-invert prose-headings:font-display prose-a:text-primary"
          dangerouslySetInnerHTML={{ __html: page.contentHtml }}
        />
        <RichVideoEnhancer rootId={`page-content-${page.id}`} />
      </article>
    </SiteShell>
  );
}
