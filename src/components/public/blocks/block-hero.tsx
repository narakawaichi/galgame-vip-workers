import { getHotTags, getSitePublic } from '@/lib/site';
import type { HeroConfig } from '@/lib/layout/types';
import { HeroCenter } from '@/components/public/hero-center';

/**
 * HERO 块：图中那种「居中标题 + 嵌入式搜索 + 热门词」布局
 *
 * 字段未填时回退到 SiteConfig.siteName / siteSubtitle / homeBgUrl，
 * 保证管理员只新增了块也能展示有意义的内容。
 *
 * 热门词来源：
 *   - config.hotKeywords 非空：直接使用（管理员手动配置）
 *   - 否则自动按文章数最多取 Tag 表前 10 个
 */
export async function BlockHero({ config }: { config: HeroConfig }) {
  const site = await getSitePublic();

  const eyebrow = config.eyebrow.trim() || `栞 · ${site.siteSubtitle}`;
  const title = config.title.trim() || site.siteName;
  const subtitle = config.subtitle.trim() || site.siteSubtitle;
  const themeColor = config.themeColor || site.themeColor;

  let hotKeywords: { slug: string; name: string }[] = [];
  if (config.showHotKeywords) {
    if (config.hotKeywords.length > 0) {
      hotKeywords = config.hotKeywords.map((name) => ({ slug: name, name }));
    } else {
      hotKeywords = await getHotTags(10);
    }
  }

  return (
    <HeroCenter
      eyebrow={eyebrow}
      title={title}
      subtitle={subtitle}
      themeColor={themeColor}
      bgUrl={config.bgUrl}
      fallbackBgUrl={site.homeBgUrl}
      height={config.height}
      searchEnabled={config.searchEnabled}
      searchPlaceholder={config.searchPlaceholder}
      hotKeywords={hotKeywords}
    />
  );
}
