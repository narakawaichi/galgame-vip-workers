import type { MetadataRoute } from 'next';

/**
 * /robots.txt
 * - 允许爬取所有内容页
 * - 阻止爬取 /admin、/api、/user、/login、/register、/forgot 等私有路径
 * - 把 sitemap.xml 公开给搜索引擎
 */
export default function robots(): MetadataRoute.Robots {
  const base = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/api', '/user', '/u/', '/login', '/register', '/forgot'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
