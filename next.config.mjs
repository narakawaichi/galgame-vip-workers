import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

// The remote Wrangler proxy is only needed by `next dev`. Running it during a
// production build makes CI/deploy unexpectedly require an interactive login.
if (process.env.NODE_ENV === 'development') {
  initOpenNextCloudflareForDev();
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  typedRoutes: false,
  experimental: {
    // Keep the client bundle lean; these imports are already tree-shaken by
    // the app and the former list included packages that are not installed.
    optimizePackageImports: ['lucide-react'],
  },
  images: {
    // The app renders first-party R2 URLs and native <img> elements. Next's
    // server image optimizer is unused and adds a separate Worker function.
    unoptimized: true,
    remotePatterns: [
      // Steam metadata and explicitly configured image proxies can still render
      // through Next/Image. Uploaded media is always served from first-party R2.
      { protocol: 'https', hostname: '**' },
      // WordPress Photon 镜像（i0~i3.wp.com）— ImageProxy `WP_I0..3` 模式
      { protocol: 'https', hostname: 'i0.wp.com' },
      { protocol: 'https', hostname: 'i1.wp.com' },
      { protocol: 'https', hostname: 'i2.wp.com' },
      { protocol: 'https', hostname: 'i3.wp.com' },
      // 搜狗图片代理 — ImageProxy `SOGOU` 模式
      { protocol: 'https', hostname: 'img02.sogoucdn.com' },
    ],
  },
  async rewrites() {
    return [
      // 文章详情：浏览器看到 /1.html，内部路由到 /post/1
      { source: '/:id(\\d+).html', destination: '/post/:id' },
    ];
  },
  async redirects() {
    return [
      // 独立页面短链兼容：旧菜单里把 URL 写成 /p/xxx，统一 308 到 /page/xxx
      // 顺带消除前端 RSC prefetch 报 GET /p/xxx?_rsc=... 404 的 console 噪音
      { source: '/p/:slug', destination: '/page/:slug', permanent: true },
    ];
  },
};

export default nextConfig;
