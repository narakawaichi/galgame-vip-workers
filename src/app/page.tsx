import { Sparkles } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';
import { BlockRenderer } from '@/components/public/blocks/block-renderer';
import { getLayoutBlocksForRender } from '@/lib/layout/server';
import { getCurrentUser } from '@/lib/auth/session';
import { resolveViewerNsfw } from '@/lib/nsfw';

// 首页依赖运行时数据库（站点配置 / 块定义 / 文章列表）
export const dynamic = 'force-dynamic';

/**
 * 首页 — 由 LayoutBlock(scope='home') 驱动渲染
 *
 * 块的内容、样式、顺序、启停均由后台 /admin/appearance/layout 配置。
 * 首次进入时会自动种入与原硬编码首页一致的 3 个块（HERO + CATEGORY_SHOWCASE + RECENT_POSTS）。
 */
export default async function HomePage() {
  const me = await getCurrentUser();
  const viewer = resolveViewerNsfw(me);
  const hideNsfw = viewer === 'guest';

  const blocks = await getLayoutBlocksForRender('home');

  return (
    <SiteShell>
      {blocks.length === 0 ? (
        <section className="container py-20">
          <EmptyState />
        </section>
      ) : (
        blocks.map((block) => (
          <BlockRenderer key={block.id} block={block} viewer={viewer} hideNsfw={hideNsfw} />
        ))
      )}
    </SiteShell>
  );
}

function EmptyState() {
  return (
    <div className="grid place-items-center rounded-3xl border border-dashed border-border/70 bg-card/40 px-6 py-20 text-center">
      <Sparkles className="h-10 w-10 text-foreground/20" />
      <h3 className="mt-4 font-display text-lg text-foreground/70">首页还没有内容</h3>
      <p className="mt-1 text-xs text-foreground/50">
        管理员请到 <code className="rounded bg-foreground/5 px-1">/admin/appearance/layout</code>{' '}
        添加块； 或发布第一篇文章后刷新本页。
      </p>
    </div>
  );
}
