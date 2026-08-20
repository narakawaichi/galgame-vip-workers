import { z } from 'zod';
import { err, errorResponse } from '@/lib/api';
import {
  ContentRepositoryError,
  type CreateContentPostInput,
  type UpdateContentPostInput,
} from '@/lib/content-repository';
import { extractImagesFromHtml } from '@/lib/html/images';
import { sanitizePostHtml } from '@/lib/sanitize';

const contentTypeSchema = z.enum(['ARTICLE', 'GAME', 'PHOTO']);
const contentStatusSchema = z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED', 'PRIVATE', 'TRASH']);
const contentFormatSchema = z.enum(['HTML', 'MARKDOWN']);
const downloadKindSchema = z.enum(['GAME', 'DLC', 'MOD', 'PATCH', 'OTHER']);
const identifierSchema = z.string().trim().min(1).max(128);
const nullableIdentifierSchema = identifierSchema.nullable().optional();
const imageUrlSchema = z.string().trim().max(2048).nullable().optional();
const nullableDateSchema = z.string().datetime().nullable().optional();

const gallerySchema = z
  .object({
    mediaId: identifierSchema.optional(),
    mediaUrl: imageUrlSchema,
    caption: z.string().max(2000).nullable().optional(),
    sortOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  })
  .refine(
    (value) => Boolean(value.mediaId || value.mediaUrl),
    'Gallery image needs a media ID or URL.',
  );

const trailerSchema = z.object({
  mediaId: identifierSchema,
  posterMediaId: nullableIdentifierSchema,
  title: z.string().max(500).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  sortOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  featured: z.boolean().optional(),
});

const downloadSchema = z.object({
  id: identifierSchema.optional(),
  kind: downloadKindSchema.optional(),
  label: z.string().trim().min(1).max(300),
  url: z.string().trim().min(1).max(4000),
  extractionCode: z.string().max(300).nullable().optional(),
  unzipPassword: z.string().max(300).nullable().optional(),
  sizeLabel: z.string().max(100).nullable().optional(),
  note: z.string().max(5000).nullable().optional(),
  sortOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
});

const gameSchema = z.object({
  steamAppId: z.number().int().positive().max(2_147_483_647).nullable().optional(),
  developer: z.string().max(500).nullable().optional(),
  publisher: z.string().max(500).nullable().optional(),
  releaseDate: z.string().max(100).nullable().optional(),
  isFree: z.boolean().optional(),
  priceCurrent: z.string().max(100).nullable().optional(),
  priceOriginal: z.string().max(100).nullable().optional(),
  discountPercent: z.number().int().min(0).max(100).nullable().optional(),
  shortDescription: z.string().max(10_000).nullable().optional(),
  aboutTheGame: z.string().max(500_000).nullable().optional(),
  pcRequirementsMin: z.string().max(100_000).nullable().optional(),
  pcRequirementsRec: z.string().max(100_000).nullable().optional(),
  supportedLanguages: z.array(z.string().trim().min(1).max(300)).max(100).optional(),
  genres: z.array(z.string().trim().min(1).max(300)).max(100).optional(),
  categories: z.array(z.string().trim().min(1).max(300)).max(100).optional(),
  metacriticScore: z.number().int().min(0).max(100).nullable().optional(),
  metacriticUrl: z.string().max(2000).nullable().optional(),
  headerMediaId: nullableIdentifierSchema,
  capsuleMediaId: nullableIdentifierSchema,
  backgroundMediaId: nullableIdentifierSchema,
  headerUrl: imageUrlSchema,
  capsuleUrl: imageUrlSchema,
  backgroundUrl: imageUrlSchema,
  websiteUrl: z.string().max(2000).nullable().optional(),
  steamFetchedAt: nullableDateSchema,
  steamRaw: z.unknown().nullable().optional(),
});

const createPostShape = {
  type: contentTypeSchema,
  status: contentStatusSchema.optional(),
  title: z.string().trim().min(1).max(500),
  slug: z.string().trim().min(1).max(200),
  excerpt: z.string().max(20_000).nullable().optional(),
  contentFormat: contentFormatSchema.optional(),
  contentHtml: z.string().max(2_000_000).optional(),
  contentMarkdown: z.string().max(2_000_000).nullable().optional(),
  contentPlain: z.string().max(2_000_000).optional(),
  coverMediaId: nullableIdentifierSchema,
  coverUrl: imageUrlSchema,
  seoTitle: z.string().max(500).nullable().optional(),
  seoDescription: z.string().max(2000).nullable().optional(),
  seoKeywords: z.string().max(2000).nullable().optional(),
  allowComments: z.boolean().optional(),
  pinned: z.boolean().optional(),
  nsfw: z.boolean().optional(),
  publishedAt: nullableDateSchema,
  scheduledFor: nullableDateSchema,
  categoryId: nullableIdentifierSchema,
  tagIds: z.array(identifierSchema).max(100).optional(),
  // Gallery size is naturally bounded by the 2 MB content field. Do not add
  // an arbitrary image-count limit to PHOTO collections.
  gallery: z.array(gallerySchema).optional(),
  game: gameSchema.nullable().optional(),
  trailers: z.array(trailerSchema).max(30).optional(),
  downloads: z.array(downloadSchema).max(100).optional(),
};

const updatePostShape = {
  // Older editors sent the post type during PATCH. It is immutable at the
  // repository layer, but accepting and discarding it keeps updates forward
  // compatible with those payloads.
  type: contentTypeSchema.optional(),
  authorId: identifierSchema.optional(),
  title: z.string().trim().min(1).max(500).optional(),
  slug: z.string().trim().min(1).max(200).optional(),
  status: contentStatusSchema.optional(),
  excerpt: z.string().max(20_000).nullable().optional(),
  contentFormat: contentFormatSchema.optional(),
  contentHtml: z.string().max(2_000_000).optional(),
  contentMarkdown: z.string().max(2_000_000).nullable().optional(),
  contentPlain: z.string().max(2_000_000).optional(),
  coverMediaId: nullableIdentifierSchema,
  coverUrl: imageUrlSchema,
  seoTitle: z.string().max(500).nullable().optional(),
  seoDescription: z.string().max(2000).nullable().optional(),
  seoKeywords: z.string().max(2000).nullable().optional(),
  allowComments: z.boolean().optional(),
  pinned: z.boolean().optional(),
  nsfw: z.boolean().optional(),
  publishedAt: nullableDateSchema,
  scheduledFor: nullableDateSchema,
  categoryId: nullableIdentifierSchema,
  tagIds: z.array(identifierSchema).max(100).optional(),
  gallery: z.array(gallerySchema).optional(),
  game: gameSchema.nullable().optional(),
  trailers: z.array(trailerSchema).max(30).optional(),
  downloads: z.array(downloadSchema).max(100).optional(),
};

export const createContentPostRequestSchema = z.object(createPostShape).strict();
export const updateContentPostRequestSchema = z
  .object(updatePostShape)
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided.');

export const createCategoryRequestSchema = z
  .object({
    type: contentTypeSchema,
    slug: z.string().trim().min(1).max(200),
    name: z.string().trim().min(1).max(200),
    description: z.string().max(2000).nullable().optional(),
    coverMediaId: nullableIdentifierSchema,
    coverUrl: imageUrlSchema,
    parentId: nullableIdentifierSchema,
    sortOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  })
  .strict();

export const updateCategoryRequestSchema = z
  .object({
    type: contentTypeSchema.optional(),
    slug: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(2000).nullable().optional(),
    coverMediaId: nullableIdentifierSchema,
    coverUrl: imageUrlSchema,
    parentId: nullableIdentifierSchema,
    sortOrder: z.number().int().min(-1_000_000).max(1_000_000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided.');

export const createTagRequestSchema = z
  .object({
    slug: z.string().trim().min(1).max(200),
    name: z.string().trim().min(1).max(200),
    description: z.string().max(2000).nullable().optional(),
    backgroundMediaId: nullableIdentifierSchema,
    backgroundUrl: imageUrlSchema,
    coverMediaId: nullableIdentifierSchema,
    coverUrl: imageUrlSchema,
  })
  .strict();

export const updateTagRequestSchema = z
  .object({
    slug: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(2000).nullable().optional(),
    backgroundMediaId: nullableIdentifierSchema,
    backgroundUrl: imageUrlSchema,
    coverMediaId: nullableIdentifierSchema,
    coverUrl: imageUrlSchema,
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field must be provided.');

function listValue(value: unknown): string[] | undefined {
  if (Array.isArray(value)) {
    const items = value.flatMap((item) => {
      if (typeof item === 'string') return [item];
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const record = item as Record<string, unknown>;
        const label = record.description ?? record.name ?? record.value;
        return typeof label === 'string' ? [label] : [];
      }
      return [];
    });
    const cleaned = items.map((item) => item.trim()).filter(Boolean);
    return cleaned.length > 0 ? cleaned : undefined;
  }
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (Array.isArray(parsed)) return listValue(parsed);
  } catch {
    // Steam fields are also stored as newline/comma separated text in the editor.
  }
  return value
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function jsonArrayValue(value: unknown): unknown[] | undefined {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return undefined;
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** Extract image sources from rich HTML without depending on a browser DOM. */
export function imageUrlsFromHtml(value: unknown): string[] {
  if (typeof value !== 'string' || !value.trim()) return [];
  const urls: string[] = [];
  for (const image of extractImagesFromHtml(value)) {
    const url = image.url.trim();
    if (/^(?:https?:\/\/|\/)/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

function galleryFromHtml(value: unknown): Array<{
  mediaUrl: string;
  caption: string | null;
  sortOrder: number;
}> {
  if (typeof value !== 'string' || !value.trim()) return [];
  const seen = new Set<string>();
  const gallery: Array<{ mediaUrl: string; caption: string | null; sortOrder: number }> = [];
  for (const image of extractImagesFromHtml(value)) {
    const mediaUrl = image.url.trim();
    if (!/^(?:https?:\/\/|\/)/i.test(mediaUrl) || seen.has(mediaUrl)) continue;
    seen.add(mediaUrl);
    gallery.push({ mediaUrl, caption: image.caption, sortOrder: gallery.length });
  }
  return gallery;
}

/** Normalize the editor's legacy field names before the strict API schema runs. */
export function normalizeContentRequest(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = { ...input };
  if (output.seoDescription === undefined && output.seoDesc !== undefined)
    output.seoDescription = output.seoDesc;
  if (output.allowComments === undefined && output.allowComment !== undefined)
    output.allowComments = output.allowComment;
  delete output.seoDesc;
  delete output.allowComment;

  // Be liberal at this boundary: older form serializers used JSON strings for
  // array fields while the current API schema uses real arrays.
  for (const key of ['tagIds', 'gallery', 'trailers', 'downloads'] as const) {
    if (typeof output[key] === 'string') {
      const parsed = jsonArrayValue(output[key]);
      if (parsed) output[key] = parsed;
    }
  }

  // PHOTO posts historically only stored their images inside the rich HTML.
  // Materialize those URLs as gallery entries so the public lightbox and the
  // gallery counter continue to work after the D1 migration.
  // The post editor keeps gallery management implicit: any image in a PHOTO
  // body is a gallery item. Treat an empty gallery like an omitted one so an
  // old form serializer cannot accidentally suppress the lightbox.
  if (
    output.type === 'PHOTO' &&
    (output.gallery === undefined || (Array.isArray(output.gallery) && output.gallery.length === 0))
  ) {
    const gallery = galleryFromHtml(output.contentHtml);
    if (gallery.length > 0) {
      output.gallery = gallery;
    }
  }

  if (output.game === null) {
    delete output.game;
  } else if (output.game && typeof output.game === 'object' && !Array.isArray(output.game)) {
    const source = output.game as Record<string, unknown>;
    const game: Record<string, unknown> = { ...source };
    // The editor stores Steam list fields as JSON/text strings, while the
    // content API intentionally accepts normalized arrays. Normalize both
    // legacy field names and same-name string values before strict parsing.
    const normalizeListField = (value: unknown, legacyValue?: unknown) => {
      if (Array.isArray(value)) return value;
      if (typeof value === 'string') return listValue(value);
      if (value == null) return listValue(legacyValue);
      return value;
    };
    game.supportedLanguages = normalizeListField(game.supportedLanguages, source.supportedLangs);
    game.genres = normalizeListField(game.genres, source.genres);
    game.categories = normalizeListField(game.categories, source.categories);
    if (game.headerUrl === undefined) game.headerUrl = source.headerImage;
    if (game.capsuleUrl === undefined) game.capsuleUrl = source.capsuleImage;
    if (game.backgroundUrl === undefined) game.backgroundUrl = source.background;
    if (game.websiteUrl === undefined) game.websiteUrl = source.website;
    if (game.steamRaw === undefined && source.rawJson !== undefined) {
      try {
        game.steamRaw =
          typeof source.rawJson === 'string' ? JSON.parse(source.rawJson) : source.rawJson;
      } catch {
        game.steamRaw = source.rawJson;
      }
    }

    // The Worker schema no longer has dedicated screenshots/movies columns.
    // Keep the editor's current values in steamRaw so the public Steam layout
    // can render them without downloading third-party media into R2.
    const screenshotItems = jsonArrayValue(source.screenshots);
    const movieItems = jsonArrayValue(source.movies);
    if (screenshotItems || movieItems) {
      const raw =
        game.steamRaw && typeof game.steamRaw === 'object' && !Array.isArray(game.steamRaw)
          ? { ...(game.steamRaw as Record<string, unknown>) }
          : {};
      if (screenshotItems) raw.screenshots = screenshotItems;
      if (movieItems) raw.movies = movieItems;
      game.steamRaw = raw;
    }
    for (const key of [
      'supportedLangs',
      'headerImage',
      'capsuleImage',
      'background',
      'website',
      'rawJson',
      'screenshots',
      'movies',
    ]) {
      delete game[key];
    }
    output.game = game;
  }

  if (Array.isArray(output.downloads)) {
    output.downloads = output.downloads.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
      const source = item as Record<string, unknown>;
      const normalized: Record<string, unknown> = {
        ...source,
        extractionCode: source.extractionCode ?? source.password,
        sizeLabel: source.sizeLabel ?? source.size,
        sortOrder: source.sortOrder ?? source.sort,
      };
      delete normalized.password;
      delete normalized.size;
      delete normalized.sort;
      return normalized;
    });
  }
  return output;
}

export function normalizeCategoryRequest(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const input = value as Record<string, unknown>;
  const output: Record<string, unknown> = {
    ...input,
    coverUrl: input.coverUrl ?? undefined,
    sortOrder: input.sortOrder ?? input.sort,
  };
  delete output.sort;
  return output;
}

function plainTextFromHtml(html: string): string {
  return html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function toCreateContentPostInput(
  value: z.infer<typeof createContentPostRequestSchema>,
  authorId: string,
): CreateContentPostInput {
  const contentHtml = sanitizePostHtml(value.contentHtml ?? '');
  return {
    ...value,
    authorId,
    game: value.game ?? undefined,
    contentHtml,
    contentPlain: value.contentPlain ?? plainTextFromHtml(contentHtml),
  };
}

export function toUpdateContentPostInput(
  value: z.infer<typeof updateContentPostRequestSchema>,
): UpdateContentPostInput {
  const { type: _type, ...withoutType } = value;
  if (value.contentHtml === undefined) return { ...withoutType, game: value.game ?? undefined };
  const contentHtml = sanitizePostHtml(value.contentHtml);
  return {
    ...withoutType,
    game: value.game ?? undefined,
    contentHtml,
    ...(value.contentPlain === undefined ? { contentPlain: plainTextFromHtml(contentHtml) } : {}),
  };
}

export function contentErrorResponse(error: unknown) {
  if (error instanceof ContentRepositoryError) {
    const status =
      error.code === 'NOT_FOUND'
        ? 404
        : error.code === 'CONFLICT'
          ? 409
          : error.code === 'INVALID_STATE'
            ? 409
            : 400;
    return err(error.code, error.message, status);
  }
  const message = error instanceof Error ? error.message : String(error);
  if (/UNIQUE constraint failed|SQLITE_CONSTRAINT_UNIQUE/i.test(message)) {
    return err('CONFLICT', 'A record with the same slug or name already exists.', 409);
  }
  if (/FOREIGN KEY constraint failed|SQLITE_CONSTRAINT_FOREIGNKEY/i.test(message)) {
    return err('INVALID_RELATION', 'The referenced record does not exist.', 400);
  }
  return errorResponse(error);
}
