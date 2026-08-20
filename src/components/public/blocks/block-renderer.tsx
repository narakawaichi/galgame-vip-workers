import type { BlockConfigByType, LayoutBlockDTO } from '@/lib/layout/types';
import type { ViewerNsfw } from '@/components/public/post-card';
import { BlockShell } from './block-shell';
import { BlockHero } from './block-hero';
import { BlockRecentPosts } from './block-recent-posts';
import { BlockCategoryShowcase } from './block-category-showcase';
import { BlockAnnouncement } from './block-announcement';
import { BlockSlideshow } from './block-slideshow';
import { BlockCta } from './block-cta';
import { BlockCustomHtml } from './block-custom-html';

interface BlockRendererProps {
  block: LayoutBlockDTO;
  viewer: ViewerNsfw;
  hideNsfw: boolean;
}

/**
 * 块渲染器：根据 type 分发到具体块组件，并用 BlockShell 包裹通用样式。
 *
 * 例外：HERO 自带「全宽顶部带」视觉，不需要 BlockShell 容器（容器宽度由 PageHero 接管），
 *   仍然把 paddingY/marginY 等转化为外层 div 的内联样式即可。
 */
export async function BlockRenderer({ block, viewer, hideNsfw }: BlockRendererProps) {
  // HERO 由 PageHero 自管 layout，外层只用 marginY 控制与上下块的间距
  if (block.type === 'HERO') {
    return (
      <div style={{ marginTop: block.style.marginY, marginBottom: block.style.marginY }}>
        <BlockHero config={block.config as BlockConfigByType['HERO']} />
      </div>
    );
  }

  switch (block.type) {
    case 'CATEGORY_SHOWCASE':
      return (
        <BlockShell style={block.style}>
          <BlockCategoryShowcase
            config={block.config as BlockConfigByType['CATEGORY_SHOWCASE']}
            viewer={viewer}
            hideNsfw={hideNsfw}
          />
        </BlockShell>
      );
    case 'RECENT_POSTS':
      return (
        <BlockShell style={block.style}>
          <BlockRecentPosts
            config={block.config as BlockConfigByType['RECENT_POSTS']}
            viewer={viewer}
            hideNsfw={hideNsfw}
          />
        </BlockShell>
      );
    case 'ANNOUNCEMENT':
      return (
        <BlockShell style={block.style}>
          <BlockAnnouncement config={block.config as BlockConfigByType['ANNOUNCEMENT']} />
        </BlockShell>
      );
    case 'SLIDESHOW':
      return (
        <BlockShell style={block.style}>
          <BlockSlideshow config={block.config as BlockConfigByType['SLIDESHOW']} />
        </BlockShell>
      );
    case 'CTA':
      return (
        <BlockShell style={block.style}>
          <BlockCta config={block.config as BlockConfigByType['CTA']} />
        </BlockShell>
      );
    case 'CUSTOM_HTML':
      return (
        <BlockShell style={block.style}>
          <BlockCustomHtml config={block.config as BlockConfigByType['CUSTOM_HTML']} />
        </BlockShell>
      );
    default:
      return null;
  }
}
