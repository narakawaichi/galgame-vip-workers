import type { Metadata } from 'next';
import type { SitePublic } from '@/lib/site';

type SiteSeoSource = Pick<
  SitePublic,
  'siteName' | 'siteSubtitle' | 'seoTitle' | 'seoDescription' | 'seoKeywords'
>;

export interface ResolvedSeo {
  title: string;
  description: string;
  keywords: string[];
}

export interface PageSeoInput {
  title: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string | null;
}

const FALLBACK_TITLE = 'Galgame VIP';
const FALLBACK_DESCRIPTION = 'Galgame VIP · 游戏与写真收藏。';
const FALLBACK_KEYWORDS = 'Galgame,视觉小说,游戏资源,写真,博客';

function textOrEmpty(value: string | null | undefined): string {
  return value?.trim() ?? '';
}

function firstText(...values: Array<string | null | undefined>): string {
  return values.map(textOrEmpty).find(Boolean) ?? '';
}

export function parseSeoKeywords(value: string | null | undefined): string[] {
  return textOrEmpty(value)
    .split(/[,，;；\n]/)
    .map((keyword) => keyword.trim())
    .filter(Boolean)
    .slice(0, 20);
}

/** Resolves the site-level defaults configured in the admin SEO settings. */
export function resolveSiteSeo(site: SiteSeoSource | null | undefined): ResolvedSeo {
  const title = firstText(site?.seoTitle, site?.siteName, FALLBACK_TITLE);
  const description = firstText(site?.seoDescription, site?.siteSubtitle, FALLBACK_DESCRIPTION);
  const keywords = parseSeoKeywords(firstText(site?.seoKeywords, FALLBACK_KEYWORDS));

  return { title, description, keywords };
}

/**
 * Per-entity fields replace only the corresponding site default. When an
 * entity has no SEO title, add the configured default title as its suffix.
 */
export function resolvePageSeo(
  site: SiteSeoSource | null | undefined,
  input: PageSeoInput,
): ResolvedSeo {
  const defaults = resolveSiteSeo(site);
  const customTitle = textOrEmpty(input.seoTitle);
  const pageTitle = firstText(input.title, defaults.title);
  const customKeywords = textOrEmpty(input.seoKeywords);

  return {
    title:
      customTitle ||
      (pageTitle === defaults.title ? defaults.title : `${pageTitle} · ${defaults.title}`),
    description: firstText(input.seoDescription, defaults.description),
    keywords: customKeywords ? parseSeoKeywords(customKeywords) : defaults.keywords,
  };
}

/**
 * Use an absolute title because dynamic pages already include the default
 * suffix. This prevents Next's root title template from appending it twice.
 */
export function metadataFromSeo(seo: ResolvedSeo): Metadata {
  return {
    title: { absolute: seo.title },
    description: seo.description,
    keywords: seo.keywords,
  };
}
