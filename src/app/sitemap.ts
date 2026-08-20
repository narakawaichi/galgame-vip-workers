import type { MetadataRoute } from 'next';
import { getD1Database } from '@/lib/cloudflare/runtime';
import { getContentRepository } from '@/lib/content-repository';
import { pageUrl, postUrl } from '@/lib/url';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  const now = new Date();
  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/ranking`, lastModified: now, changeFrequency: 'hourly', priority: 0.7 },
    { url: `${base}/archive`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/search`, lastModified: now, changeFrequency: 'monthly', priority: 0.3 },
    { url: `${base}/links`, lastModified: now, changeFrequency: 'weekly', priority: 0.4 },
  ];

  try {
    const db = await getD1Database();
    const repo = await getContentRepository();
    const [posts, pages, categories, tags] = await Promise.all([
      repo.listPublicPosts({ page: 1, pageSize: 60 }),
      db
        .prepare(
          "SELECT slug, updated_at, published_at FROM pages WHERE status = 'PUBLISHED' AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 1000",
        )
        .all<{ slug: string; updated_at: string; published_at: string | null }>(),
      repo.listCategories({ publishedOnly: true, includeEmpty: false }),
      repo.listTags({ publishedOnly: true, includeEmpty: false, page: 1, pageSize: 1000 }),
    ]);

    const postEntries = posts.items.map((post) => ({
      url: `${base}${postUrl(post.numericId ?? 0)}`,
      lastModified: new Date(post.updatedAt || post.publishedAt || now),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
    const pageEntries = pages.results.map((page) => ({
      url: `${base}${pageUrl(page.slug)}`,
      lastModified: new Date(page.updated_at || page.published_at || now.toISOString()),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    }));
    const categoryEntries = categories.map((category) => ({
      url: `${base}/category/${category.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.6,
    }));
    const tagEntries = tags.items.map((tag) => ({
      url: `${base}/tag/${tag.slug}`,
      lastModified: now,
      changeFrequency: 'weekly' as const,
      priority: 0.4,
    }));
    return [...staticEntries, ...postEntries, ...pageEntries, ...categoryEntries, ...tagEntries];
  } catch {
    return staticEntries;
  }
}
