import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { Calendar, FileText, ImageIcon, Tag as TagIcon, User as UserIcon } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';
import { SteamLayout } from '@/components/public/steam-layout';
import { PhotoGallery } from '@/components/public/photo-gallery';
import { PhotoDownloads } from '@/components/public/photo-downloads';
import { CommentsSection } from '@/components/public/comments-section';
import { getContentRepository } from '@/lib/content-repository';
import { getSitePublic } from '@/lib/site';
import { getCurrentUser } from '@/lib/auth/session';
import { resolveViewerNsfw, viewerCanReadNsfw } from '@/lib/nsfw';
import { NsfwGate } from '@/components/public/nsfw-gate';
import { PageHero } from '@/components/public/page-hero';
import { authorUrl } from '@/lib/url';
import { RichVideoEnhancer } from '@/components/public/rich-video-enhancer';
import { extractImagesFromHtml, stripImagesFromHtml } from '@/lib/html/images';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';

/**
 * 统一的文章详情入口（GAME / PHOTO 共用）。
 *
 * - 经由 `next.config.mjs` 的 rewrites 把 `/[id].html` 映射到这里
 * - 直接访问 `/post/[id]` 也能命中（SEO 通常以 .html 形式对外）
 * - 如果想强制规范化，可以在这里 redirect 到 `/[id].html`
 *
 * 旧的 `/games/[slug]`、`/photos/[slug]` 已下架；如果有外链命中
 * 那两个老路径，会由对应的 page.tsx 负责 301 跳转过来。
 */
export async function generateMetadata(props: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const params = await props.params;
  const post = await (await getContentRepository()).getPublicPostByNumericId(Number(params.id));
  if (!post) return { title: '未找到' };

  const site = await getSitePublic().catch(() => null);
  const seo = resolvePageSeo(site, {
    title: post.title,
    seoTitle: post.seoTitle,
    seoDescription: post.seoDescription,
    seoKeywords: post.seoKeywords,
  });
  const base = (process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '');
  const url = `${base}/${post.numericId}.html`;

  // Open Graph 图优先使用文章封面；图片图集可回退第一张图，游戏才可回退 Steam header。
  const fallbackCover =
    post.cover?.url ||
    (post.type === 'PHOTO' ? post.gallery[0]?.media.url : null) ||
    post.game?.header?.url ||
    site?.homeBgUrl ||
    null;
  const ogImage = fallbackCover ? toAbsoluteUrl(fallbackCover, base) : undefined;

  return {
    ...metadataFromSeo(seo),
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title: seo.title,
      description: seo.description,
      url,
      siteName: site?.siteName,
      locale: 'zh_CN',
      publishedTime: post.publishedAt ?? undefined,
      modifiedTime: post.updatedAt,
      authors: post.author ? [post.author.displayName] : undefined,
      tags: post.tags?.map((t) => t.name),
      images: ogImage ? [{ url: ogImage, alt: post.title }] : undefined,
    },
    twitter: {
      card: ogImage ? 'summary_large_image' : 'summary',
      title: seo.title,
      description: seo.description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

/** 把站内相对路径补全为绝对 URL；已是 http(s) 原样返回 */
function toAbsoluteUrl(u: string, base: string): string {
  if (/^https?:\/\//i.test(u)) return u;
  return `${base}${u.startsWith('/') ? '' : '/'}${u}`;
}

export default async function PostDetailPage(props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const numericId = Number(params.id);
  if (!Number.isFinite(numericId) || numericId <= 0) notFound();

  // 先校验 NSFW，再读取正文，避免被拦截的访客拿到受限内容。
  const repo = await getContentRepository();
  const postPreview = await repo.getPublicPostByNumericId(numericId);
  if (!postPreview) notFound();

  const [site, me] = await Promise.all([getSitePublic(), getCurrentUser()]);
  const viewer = resolveViewerNsfw(me);

  // NSFW 文章对 guest / restricted 全部拦截：guest 一律 404，restricted 显示「去用户中心开启」页
  if (postPreview.nsfw && !viewerCanReadNsfw(viewer)) {
    if (viewer === 'guest') notFound();
    return <NsfwGate viewer="restricted" />;
  }

  const post = await repo.getPublicPostByNumericId(numericId);
  if (!post) notFound();

  // 直接访问 /post/123 时，规范化为 /123.html
  // （/123.html 经 rewrites 进入这里时，URL bar 仍是 .html 不会触发 redirect）
  // 实际项目可按需要决定是否启用强制重定向：
  //   if (params.id !== String(post.numericId)) redirect(postUrl(post.numericId));

  const author = post.author;

  if (post.type === 'GAME') {
    return (
      <SiteShell>
        <div className="post-page">
        {post.game ? (
          <SteamLayout
            title={post.title}
            excerpt={post.excerpt}
            category={post.category}
            coverUrl={post.cover?.url ?? null}
            contentHtml={post.contentHtml}
            postTags={post.tags.map((t) => ({
              id: t.id,
              name: t.name,
              slug: t.slug,
            }))}
            game={{
              headerImage: post.game.header?.url ?? null,
              capsuleImage: post.game.capsule?.url ?? null,
              developer: post.game.developer,
              publisher: post.game.publisher,
              releaseDate: post.game.releaseDate,
              isFree: post.game.isFree,
              priceCurrent: post.game.priceCurrent,
              priceOriginal: post.game.priceOriginal,
              discountPercent: post.game.discountPercent,
              shortDescription: post.game.shortDescription,
              aboutTheGame: post.game.aboutTheGame,
              pcRequirementsMin: post.game.pcRequirementsMin,
              pcRequirementsRec: post.game.pcRequirementsRec,
              metacriticScore: post.game.metacriticScore,
              metacriticUrl: post.game.metacriticUrl,
              website: post.game.websiteUrl,
              genres: post.game.genres.map((description) => ({ id: description, description })),
              categories: post.game.categories.map((description, id) => ({ id, description })),
              // Prefer explicitly managed media relations. Steam metadata from
              // older/newly migrated posts is retained in game.steamRaw and is
              // used as a fallback so the media rail never silently disappears.
              screenshots:
                post.gallery.length > 0
                  ? post.gallery.map((image) => ({
                      id: Number(image.sortOrder),
                      path_thumbnail: image.media.url,
                      path_full: image.media.url,
                    }))
                  : post.game.screenshots,
              movies:
                post.trailers.length > 0
                  ? post.trailers.map((trailer) => ({
                      id: trailer.sortOrder,
                      name: trailer.title ?? undefined,
                      thumbnail: trailer.poster?.url ?? trailer.media.url,
                      mp4: { max: trailer.media.url },
                    }))
                  : post.game.movies,
              // downloads 现在挂在 Post 根级 —— 从 post.downloads 取
              downloads: post.downloads.map((d) => ({
                id: d.id,
                kind: d.kind,
                label: d.label,
                url: d.url,
                password: d.extractionCode,
                unzipPassword: d.unzipPassword,
                size: d.sizeLabel,
                note: d.note,
                clickCount: d.clickCount,
              })),
            }}
          />
        ) : (
          <div className="container py-8">
            <h1 className="font-display text-2xl font-bold">{post.title}</h1>
            <div
              id={`post-content-${post.id}`}
              className="prose prose-sm mt-4 max-w-none dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: post.contentHtml }}
            />
            <RichVideoEnhancer rootId={`post-content-${post.id}`} />
          </div>
        )}
        <div className="container">
          <CommentsSection
            slug={post.slug}
            allowComment={post.allowComments}
            needLogin={site.commentNeedLogin}
          />
        </div>
        </div>
      </SiteShell>
    );
  }

  // 普通文章：保留独立博客阅读排版，不进入游戏的 Steam 资料页或图片图集。
  // Hero 只取文章封面，未设封面时保持干净的站点背景，不回退 Steam 素材或首页背景。
  if (post.type === 'ARTICLE') {
    return (
      <SiteShell>
        <div className="post-page">
        <PageHero
          eyebrow={post.category ? `ARTICLE · ${post.category.name}` : 'ARTICLE · 文章'}
          icon={<FileText className="h-3.5 w-3.5" />}
          title={post.title}
          subtitle={post.excerpt ?? undefined}
          bgUrl={post.cover?.url ?? null}
          fallbackBgUrl={null}
          height="short"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-foreground/65">
            <a
              href={authorUrl(author.username)}
              className="inline-flex items-center gap-1.5 hover:text-primary"
            >
              {author.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={author.avatarUrl}
                  alt=""
                  className="h-5 w-5 rounded-full object-cover ring-1 ring-border/50"
                />
              ) : (
                <UserIcon className="h-3.5 w-3.5" />
              )}
              <span className="font-medium text-foreground/85">{author.displayName}</span>
            </a>
            {post.publishedAt && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {new Date(post.publishedAt).toLocaleDateString('zh-CN')}
              </span>
            )}
            {post.tags.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-1">
                <TagIcon className="h-3.5 w-3.5" />
                {post.tags.map((tag) => (
                  <a
                    key={tag.id}
                    href={`/tag/${tag.slug}`}
                    className="rounded-full bg-foreground/10 px-2 py-0.5 hover:bg-primary/15 hover:text-primary"
                  >
                    #{tag.name}
                  </a>
                ))}
              </span>
            )}
          </div>
        </PageHero>

        <article className="container py-8 sm:py-12">
          <div
            id={`post-content-${post.id}`}
            className="prose prose-sm mx-auto max-w-3xl dark:prose-invert prose-headings:font-display prose-a:text-primary prose-img:max-w-full prose-img:rounded-xl prose-video:max-w-full"
            dangerouslySetInnerHTML={{ __html: post.contentHtml }}
          />
          <RichVideoEnhancer rootId={`post-content-${post.id}`} />
          <div className="mx-auto max-w-3xl">
            <CommentsSection
              slug={post.slug}
              allowComment={post.allowComments}
              needLogin={site.commentNeedLogin}
            />
          </div>
        </article>
        </div>
      </SiteShell>
    );
  }

  // PHOTO 类型：自定义 Hero（封面背景 + 标题 / 元数据胶囊）→ 下载源 → 瀑布流图集
  // 设计目标：
  //   - 顶部带主题色滤镜的封面图作为视觉锚点（参考 SteamLayout 的氛围）
  //   - 头像 + 作者 + 发布时间 + 标签 一行排开，不再挤在 PageHero 里
  //   - 下载区在瀑布前面，避免用户拉到底才看到
  //   - 5 列瀑布（在 PhotoGallery 内实现）
  // PHOTO posts created before gallery materialization retain their images in
  // rich HTML. Keep them interactive immediately instead of requiring an
  // editor round-trip before the image wall and its background can render.
  const photoImages =
    post.gallery.length > 0
      ? post.gallery.map((g) => ({
          id: g.id,
          url: g.media.url,
          caption: g.caption,
          width: g.media.width,
          height: g.media.height,
        }))
      : extractImagesFromHtml(post.contentHtml)
          .filter((image) => /^(?:https?:\/\/|\/)/i.test(image.url))
          .map((image, sortOrder) => ({
            id: `body-image-${sortOrder}`,
            url: image.url,
            caption: image.caption ?? image.alt,
            width: image.width,
            height: image.height,
          }));
  const heroBg = post.cover?.url ?? photoImages[0]?.url ?? site.homeBgUrl ?? null;
  const photoTextHtml = stripImagesFromHtml(post.contentHtml);

  return (
    <SiteShell>
      <div className="post-page relative isolate overflow-hidden">
        {/* 文章自己的首图优先作为背景，和 GAME 的 Steam hero 保持同一层级。 */}
        {heroBg && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[600px] bg-cover bg-center opacity-55"
              style={{ backgroundImage: `url(${heroBg})` }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[600px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(20,18,32,0.32) 0%, rgba(20,18,32,0.08) 38%, rgba(253,252,248,0) 78%, hsl(var(--background)) 100%)',
              }}
            />
          </>
        )}

        {/* 顶部预留 ≈ 两个顶部导航高度（默认 nav 约 64px），避免标题贴着导航 */}
        <div className="container relative z-10 pb-8 pt-24 sm:pb-12 sm:pt-32">
          {/* eyebrow */}
          <div className="bg-primary/12 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium text-primary">
            <ImageIcon className="h-3 w-3" />
            {post.category ? `PHOTO · ${post.category.name}` : 'PHOTO · 图片'}
            <span className="text-primary/55">·</span>
            <span className="text-primary/75">{photoImages.length} 张</span>
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold leading-tight sm:text-4xl">
            {post.title}
          </h1>
          {post.excerpt && (
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-foreground/70">
              {post.excerpt}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-foreground/65">
            <a
              href={authorUrl(author.username)}
              className="inline-flex items-center gap-1.5 hover:text-primary"
            >
              {author.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={author.avatarUrl}
                  alt=""
                  className="h-5 w-5 rounded-full object-cover ring-1 ring-border/50"
                />
              ) : (
                <UserIcon className="h-3 w-3" />
              )}
              <span className="font-medium text-foreground/85">{author.displayName}</span>
            </a>
            {post.publishedAt && (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {new Date(post.publishedAt).toLocaleDateString('zh-CN')}
              </span>
            )}
            {post.tags.length > 0 && (
              <span className="inline-flex flex-wrap items-center gap-1">
                <TagIcon className="h-3 w-3" />
                {post.tags.map((t) => (
                  <a
                    key={t.id}
                    href={`/tag/${t.slug}`}
                    className="rounded-full bg-foreground/10 px-2 py-0.5 hover:bg-primary/15 hover:text-primary"
                  >
                    #{t.name}
                  </a>
                ))}
              </span>
            )}
          </div>

          {/* 下载区（合集压缩包等）；放在瀑布前面，关键资源不被淹没 */}
          {post.downloads.length > 0 && (
            <div className="mt-7">
              <PhotoDownloads
                items={post.downloads.map((d) => ({
                  id: d.id,
                  label: d.label,
                  url: d.url,
                  password: d.extractionCode,
                  unzipPassword: d.unzipPassword,
                  size: d.sizeLabel,
                  note: d.note,
                  clickCount: d.clickCount,
                }))}
              />
            </div>
          )}

          {/* 图片补充说明（contentHtml）：仅在有内容时渲染，宽度不超过瀑布最大宽 */}
          {photoTextHtml && (
            <>
              <div
                id={`photo-content-${post.id}`}
                className="prose prose-sm mx-auto mt-7 max-w-3xl dark:prose-invert prose-headings:font-display prose-a:text-primary prose-img:max-w-full prose-img:rounded-xl prose-video:max-w-full"
                dangerouslySetInnerHTML={{ __html: photoTextHtml }}
              />
              <RichVideoEnhancer rootId={`photo-content-${post.id}`} />
            </>
          )}

          {/* 瀑布流图集 */}
          {photoImages.length > 0 && (
            <div className="mt-8">
              <h2 className="mb-3 inline-flex items-center gap-2 font-display text-lg font-semibold">
                <ImageIcon className="h-4 w-4 text-primary" />
                图集 · {photoImages.length} 张
              </h2>
              <PhotoGallery images={photoImages} />
            </div>
          )}

          <CommentsSection
            slug={post.slug}
            allowComment={post.allowComments}
            needLogin={site.commentNeedLogin}
          />
        </div>
      </div>
    </SiteShell>
  );
}
