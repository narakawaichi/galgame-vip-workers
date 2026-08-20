/**
 * Rich-text image helpers.
 *
 * This module intentionally does not use a DOM implementation. It only needs
 * to inspect image attributes and figure captions from editor-produced HTML;
 * carrying a full HTML parser into the Worker for that small task costs a
 * meaningful amount of compressed bundle space.
 */

export interface ExtractedImage {
  url: string;
  alt: string | null;
  caption: string | null;
  width: number | null;
  height: number | null;
}

interface HtmlTag {
  name: string;
  start: number;
  end: number;
  closing: boolean;
  raw: string;
}

const ATTRIBUTE_PATTERN = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const ENTITY_PATTERN = /&(?:#(\d+)|#x([\da-f]+)|quot|apos|amp|lt|gt);/gi;

function parseIntSafe(value: string | null | undefined): number | null {
  if (!value) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function decodeHtml(value: string): string {
  return value.replace(ENTITY_PATTERN, (entity, decimal, hexadecimal) => {
    if (decimal) return String.fromCodePoint(Number(decimal));
    if (hexadecimal) return String.fromCodePoint(Number.parseInt(hexadecimal, 16));

    switch (entity.toLowerCase()) {
      case '&quot;':
        return '"';
      case '&apos;':
        return "'";
      case '&amp;':
        return '&';
      case '&lt;':
        return '<';
      case '&gt;':
        return '>';
      default:
        return entity;
    }
  });
}

function attributes(tag: HtmlTag): Map<string, string> {
  const values = new Map<string, string>();
  const body = tag.raw.replace(/^<\s*\/?\s*[\w:-]+/i, '').replace(/\/?\s*>$/, '');

  for (const match of body.matchAll(ATTRIBUTE_PATTERN)) {
    const name = match[1]?.toLowerCase();
    if (!name) continue;
    values.set(name, decodeHtml(match[2] ?? match[3] ?? match[4] ?? ''));
  }
  return values;
}

/**
 * Return tags without being confused by a `>` inside a quoted attribute.
 * Editor HTML is trusted structured content, so comments and declarations can
 * simply be skipped here.
 */
function findTags(html: string): HtmlTag[] {
  const tags: HtmlTag[] = [];
  let cursor = 0;

  while (cursor < html.length) {
    const start = html.indexOf('<', cursor);
    if (start === -1) break;

    if (html.startsWith('<!--', start)) {
      const commentEnd = html.indexOf('-->', start + 4);
      cursor = commentEnd === -1 ? html.length : commentEnd + 3;
      continue;
    }

    const first = html[start + 1];
    if (!first || (first !== '/' && !/[A-Za-z]/.test(first))) {
      cursor = start + 1;
      continue;
    }

    let quote: '"' | "'" | null = null;
    let end = start + 1;
    for (; end < html.length; end += 1) {
      const char = html[end];
      if (quote) {
        if (char === quote) quote = null;
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>') {
        break;
      }
    }

    if (end >= html.length) break;
    const raw = html.slice(start, end + 1);
    const match = raw.match(/^<\s*(\/)?\s*([\w:-]+)/i);
    if (match) {
      tags.push({
        name: match[2].toLowerCase(),
        start,
        end: end + 1,
        closing: Boolean(match[1]),
        raw,
      });
    }
    cursor = end + 1;
  }

  return tags;
}

function textContent(html: string): string {
  return decodeHtml(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function figureCaption(html: string, figureStart: number, figureEnd: number): string | null {
  const content = html.slice(figureStart, figureEnd);
  const match = content.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption\s*>/i);
  return match ? textContent(match[1]) || null : null;
}

interface FigureRange {
  start: number;
  end: number;
}

function figureRanges(tags: HtmlTag[], htmlLength: number): FigureRange[] {
  const ranges: FigureRange[] = [];
  const openFigures: HtmlTag[] = [];

  for (const tag of tags) {
    if (tag.name !== 'figure') continue;
    if (!tag.closing && !/\/\s*>$/.test(tag.raw)) {
      openFigures.push(tag);
    } else if (tag.closing) {
      const opening = openFigures.pop();
      if (opening) ranges.push({ start: opening.start, end: tag.end });
    }
  }

  // Keep an incomplete pasted figure useful for image extraction.
  for (const opening of openFigures) ranges.push({ start: opening.start, end: htmlLength });
  return ranges;
}

function imageCaption(html: string, image: HtmlTag, figures: FigureRange[]): string | null {
  const parent = figures
    .filter((figure) => figure.start < image.start && image.end < figure.end)
    .sort((a, b) => a.end - a.start - (b.end - b.start))[0];
  return parent ? figureCaption(html, parent.start, parent.end) : null;
}

export function extractImagesFromHtml(html: string): ExtractedImage[] {
  if (!html) return [];

  const tags = findTags(html);
  const figures = figureRanges(tags, html.length);
  const images: ExtractedImage[] = [];

  for (const tag of tags) {
    if (tag.name !== 'img' || tag.closing) continue;
    const attrs = attributes(tag);
    const url = attrs.get('src') || attrs.get('data-src') || attrs.get('data-original');
    if (!url || url.startsWith('data:')) continue;

    images.push({
      url,
      alt: attrs.get('alt')?.trim() || null,
      caption: imageCaption(html, tag, figures),
      width: parseIntSafe(attrs.get('width')),
      height: parseIntSafe(attrs.get('height')),
    });
  }

  return images;
}

export function pickFirstImageUrl(html: string): string | null {
  return extractImagesFromHtml(html)[0]?.url ?? null;
}

/**
 * Remove image nodes from a PHOTO article's rich body before rendering its
 * text section. PHOTO images are rendered by PhotoGallery instead, so the
 * body must not show every image a second time above the waterfall.
 */
export function stripImagesFromHtml(html: string): string {
  if (!html) return '';

  const imageTags = findTags(html).filter((tag) => tag.name === 'img' && !tag.closing);
  let withoutImages = html;
  for (const image of [...imageTags].reverse()) {
    withoutImages = withoutImages.slice(0, image.start) + withoutImages.slice(image.end);
  }

  // An image-only figure becomes an empty box after removing its image. Keep
  // figures with a caption or other visible text, and discard the rest.
  return withoutImages
    .replace(/<figure\b[^>]*>[\s\S]*?<\/figure\s*>/gi, (figure) =>
      textContent(figure) ? figure : '',
    )
    .trim();
}
