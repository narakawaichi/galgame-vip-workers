import { NextResponse } from 'next/server';
import { getContentRepository } from '@/lib/content-repository';
import { getSitePublic } from '@/lib/site';
import { postUrl } from '@/lib/url';

export const dynamic = 'force-dynamic';

/** RSS 2.0 feed backed entirely by D1/R2 media URLs. */
export async function GET() {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const site = await getSitePublic().catch(() => null);
  const title = site?.siteName ?? '栞 · Shiori';
  const description = site?.seoDescription || site?.siteSubtitle || '游戏与影像的私人书签';
  let posts: Awaited<
    ReturnType<Awaited<ReturnType<typeof getContentRepository>>['getPublicPostBySlug']>
  >[] = [];

  try {
    const repo = await getContentRepository();
    const cards = await repo.listPublicPosts({ page: 1, pageSize: 30, sort: 'LATEST' });
    posts = await Promise.all(cards.items.map((card) => repo.getPublicPostBySlug(card.slug)));
  } catch {
    posts = [];
  }

  const items = posts
    .filter((post): post is NonNullable<typeof post> => Boolean(post?.numericId))
    .map((post) => {
      const url = `${base}${postUrl(post.numericId as number)}`;
      const published = new Date(post.publishedAt || post.updatedAt);
      const cover = post.cover?.url
        ? `<enclosure url="${escapeXml(absoluteUrl(post.cover.url, base))}" type="${guessImageMime(post.cover.url)}" />`
        : '';
      const excerpt = post.excerpt ?? stripHtml(post.contentHtml).slice(0, 200);
      return `    <item>
      <title>${cdata(post.title)}</title>
      <link>${escapeXml(url)}</link>
      <guid isPermaLink="true">${escapeXml(url)}</guid>
      <pubDate>${published.toUTCString()}</pubDate>
      <dc:creator>${cdata(post.author.displayName)}</dc:creator>
      <category>${escapeXml(post.type)}</category>
      ${cover}
      <description>${cdata(excerpt)}</description>
      <content:encoded>${cdata(post.contentHtml)}</content:encoded>
    </item>`;
    })
    .join('\n');

  const lastBuildDate = posts[0]
    ? new Date(posts[0].updatedAt).toUTCString()
    : new Date().toUTCString();
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${cdata(title)}</title>
    <link>${escapeXml(base)}</link>
    <atom:link href="${escapeXml(base)}/feed.xml" rel="self" type="application/rss+xml" />
    <description>${cdata(description)}</description>
    <language>zh-CN</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <generator>Shiori Workers</generator>
${items}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300',
    },
  });
}

function absoluteUrl(value: string, base: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `${base}${value.startsWith('/') ? '' : '/'}${value}`;
}

function guessImageMime(url: string): string {
  const match = url.toLowerCase().match(/\.(png|jpe?g|gif|webp|avif)(\?|$)/);
  if (!match) return 'image/jpeg';
  return `image/${match[1] === 'jpg' ? 'jpeg' : match[1]}`;
}

function cdata(value: string): string {
  return `<![CDATA[${(value ?? '').split(']]>').join(']]]]><![CDATA[>')}]]>`;
}

function escapeXml(value: string): string {
  return (value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripHtml(html: string): string {
  return (html ?? '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
