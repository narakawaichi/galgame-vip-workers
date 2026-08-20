import { ExternalLink, Link2, Tag } from 'lucide-react';
import { SiteShell } from '@/components/public/site-shell';
import { PageHero } from '@/components/public/page-hero';
import { getSitePublic } from '@/lib/site';
import { listApprovedFriendLinks } from '@/lib/friend-links-repository';
import { listFriendLinkCategories } from '@/lib/friend-links-repository';
import { metadataFromSeo, resolvePageSeo } from '@/lib/seo';
import { FriendApplyForm } from '@/components/public/friend-apply-form';
import { FriendLinksFilterBar } from '@/components/public/friend-links-filter-bar';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const site = await getSitePublic();
  return metadataFromSeo(resolvePageSeo(site, { title: '友情链接' }));
}

export default async function LinksPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const params = await searchParams;
  const activeCategory = params.category?.trim() || '';
  const [site, allLinks, configuredCategories] = await Promise.all([
    getSitePublic(),
    listApprovedFriendLinks(500),
    listFriendLinkCategories(),
  ]);
  const links = activeCategory
    ? allLinks.filter(
        (link) => link.category.toLocaleLowerCase() === activeCategory.toLocaleLowerCase(),
      )
    : allLinks;
  const categoriesByName = new Map(
    configuredCategories.map((category) => [category.name, category]),
  );
  for (const link of allLinks) {
    if (!categoriesByName.has(link.category)) {
      categoriesByName.set(link.category, {
        id: `legacy-${link.category}`,
        name: link.category,
        description: null,
        sort: 0,
        createdAt: '',
        updatedAt: '',
      });
    }
  }
  const filterCategories = [...categoriesByName.values()]
    .map((category) => ({
      name: category.name,
      count: allLinks.filter((link) => link.category === category.name).length,
    }))
    .filter(
      (category) => category.count > 0 || !activeCategory || category.name === activeCategory,
    );
  const grouped = new Map<string, typeof links>();
  for (const link of links) {
    const category = link.category || '友情链接';
    const group = grouped.get(category) ?? [];
    group.push(link);
    grouped.set(category, group);
  }

  return (
    <SiteShell>
      <PageHero
        eyebrow="FRIEND LINKS · 友情链接"
        icon={<Link2 className="h-3.5 w-3.5" />}
        title="友情链接"
        subtitle={
          site.enableFriendApply
            ? '发现更多有趣的小站点，也欢迎提交你的站点加入友情链接。'
            : '发现更多有趣的小站点，感谢每一位朋友的支持。'
        }
        themeColor={site.themeColor}
      />
      <section className="container relative z-10 -mt-12 pb-8 pt-0 sm:-mt-16 sm:pb-10">
        <FriendLinksFilterBar categories={filterCategories} total={links.length} />
        {grouped.size === 0 ? (
          <div className="grid place-items-center rounded-3xl border border-dashed border-border/70 bg-card/40 px-6 py-16 text-center">
            <Link2 className="h-8 w-8 text-foreground/25" />
            <p className="mt-3 text-sm text-foreground/60">暂未收录友情链接</p>
          </div>
        ) : (
          <div className="space-y-10">
            {[...grouped.entries()].map(([category, items]) => (
              <section key={category}>
                <div className="mb-4 flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Tag className="h-3.5 w-3.5" />
                  </span>
                  <h2 className="font-display text-base font-semibold">{category}</h2>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] text-primary">
                    {items.length}
                  </span>
                </div>
                <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((link) => (
                    <li key={link.id}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener nofollow"
                        className="group flex items-start gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-card-float"
                      >
                        {link.logoUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={link.logoUrl}
                            alt={link.name}
                            className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-border/40"
                          />
                        ) : (
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/10 font-display text-lg font-bold text-primary">
                            {link.name.slice(0, 1)}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="line-clamp-1 font-display text-sm font-semibold group-hover:text-primary">
                              {link.name}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-foreground/30 group-hover:text-primary" />
                          </div>
                          <div className="line-clamp-1 text-[11px] text-foreground/45">
                            {link.url.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                          </div>
                          {link.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-foreground/65">
                              {link.description}
                            </p>
                          )}
                        </div>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        {site.enableFriendApply && (
          <div id="apply" className="mt-14 scroll-mt-24">
            <FriendApplyForm notice={site.friendApplyNotice} categories={configuredCategories} />
          </div>
        )}
      </section>
    </SiteShell>
  );
}
