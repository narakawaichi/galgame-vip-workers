import type { ImgHTMLAttributes } from 'react';

/**
 * Shared image renderer for R2 media and public third-party images.
 *
 * Uploads are served by the site's `/media/*` R2 route. Public image URLs
 * (such as Steam artwork) are intentionally loaded by the browser directly.
 */
export interface MediaImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src: string | null | undefined;
  /** Optional placeholder used only when `src` is empty. */
  fallbackSrc?: string;
}

export function MediaImage({ src, fallbackSrc, alt = '', ...rest }: MediaImageProps) {
  const resolvedSrc = src ?? '';
  if (!resolvedSrc && !fallbackSrc) return null;

  // eslint-disable-next-line @next/next/no-img-element
  return <img src={resolvedSrc || fallbackSrc} alt={alt} {...rest} />;
}
