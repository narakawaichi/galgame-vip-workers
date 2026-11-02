import { getD1Database, toBoolean, utcNow } from '@/lib/cloudflare/runtime';
import { resolveImageMediaId } from '@/lib/media-repository';

/** The database schema deliberately has no VIDEO article type. */
export const CONTENT_POST_TYPES = ['ARTICLE', 'GAME', 'PHOTO'] as const;
export const CONTENT_POST_STATUSES = [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'PRIVATE',
  'TRASH',
] as const;
export const CONTENT_FORMATS = ['HTML', 'MARKDOWN'] as const;
export const DOWNLOAD_KINDS = ['GAME', 'DLC', 'MOD', 'PATCH', 'OTHER'] as const;

// D1 batch requests are intentionally kept below the platform's practical
// statement limit. Splitting the relation inserts makes PHOTO galleries scale
// with the article body instead of imposing an arbitrary image-count limit.
const D1_BATCH_STATEMENT_LIMIT = 80;

async function runStatementBatches(
  db: D1Database,
  statements: readonly D1PreparedStatement[],
): Promise<void> {
  for (let start = 0; start < statements.length; start += D1_BATCH_STATEMENT_LIMIT) {
    await db.batch(
      statements.slice(start, start + D1_BATCH_STATEMENT_LIMIT) as D1PreparedStatement[],
    );
  }
}

export type ContentPostType = (typeof CONTENT_POST_TYPES)[number];
export type ContentPostStatus = (typeof CONTENT_POST_STATUSES)[number];
export type ContentFormat = (typeof CONTENT_FORMATS)[number];
export type DownloadKind = (typeof DOWNLOAD_KINDS)[number];
export type PublicPostSort = 'LATEST' | 'OLDEST' | 'MOST_COMMENTED';

export class ContentRepositoryError extends Error {
  readonly name = 'ContentRepositoryError';

  constructor(
    message: string,
    readonly code:
      | 'INVALID_INPUT'
      | 'NOT_FOUND'
      | 'CONFLICT'
      | 'INVALID_RELATION'
      | 'INVALID_STATE' = 'INVALID_INPUT',
  ) {
    super(message);
  }
}

export interface ContentMedia {
  id: string;
  url: string;
  alt: string | null;
  title: string | null;
  width: number | null;
  height: number | null;
  mime: string;
}

export interface ContentAuthor {
  id: string;
  username: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
}

export interface ContentCategoryRef {
  id: string;
  slug: string;
  name: string;
  type: ContentPostType;
}

export interface ContentCategory extends ContentCategoryRef {
  description: string | null;
  cover: ContentMedia | null;
  parentId: string | null;
  parent: ContentCategoryRef | null;
  sortOrder: number;
  postCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContentTag {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  background: ContentMedia | null;
  postCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContentPostCard {
  id: string;
  numericId: number | null;
  type: ContentPostType;
  status: ContentPostStatus;
  title: string;
  slug: string;
  excerpt: string | null;
  cover: ContentMedia | null;
  gameIcon: ContentMedia | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  pinned: boolean;
  nsfw: boolean;
  category: ContentCategoryRef | null;
  /** Lightweight GAME metadata used by public resource cards. */
  game: Pick<GamePostData, 'steamAppId' | 'developer' | 'releaseDate' | 'websiteUrl'> | null;
  author: ContentAuthor;
  commentsCount: number;
  galleryCount: number;
}

export interface GamePostData {
  steamAppId: number | null;
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  isFree: boolean;
  priceCurrent: string | null;
  priceOriginal: string | null;
  discountPercent: number | null;
  shortDescription: string | null;
  aboutTheGame: string | null;
  pcRequirementsMin: string | null;
  pcRequirementsRec: string | null;
  supportedLanguages: string[];
  genres: string[];
  categories: string[];
  metacriticScore: number | null;
  metacriticUrl: string | null;
  header: ContentMedia | null;
  capsule: ContentMedia | null;
  background: ContentMedia | null;
  websiteUrl: string | null;
  steamFetchedAt: string | null;
  steamRaw: unknown | null;
  /** Steam store media retained inside steamRaw after the D1 migration. */
  screenshots: Array<{ id?: number; path_thumbnail?: string; path_full?: string }>;
  movies: Array<{
    id?: number;
    name?: string;
    thumbnail?: string;
    webm?: { '480'?: string; max?: string };
    mp4?: { '480'?: string; max?: string };
    dash_av1?: string;
    dash_h264?: string;
    hls_h264?: string;
  }>;
  updatedAt: string;
}

export interface GameTrailer {
  id: string;
  media: ContentMedia;
  poster: ContentMedia | null;
  title: string | null;
  description: string | null;
  sortOrder: number;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostGalleryImage {
  id: string;
  media: ContentMedia;
  caption: string | null;
  sortOrder: number;
  createdAt: string;
}

export interface DownloadLink {
  id: string;
  kind: DownloadKind;
  label: string;
  url: string;
  extractionCode: string | null;
  unzipPassword: string | null;
  sizeLabel: string | null;
  note: string | null;
  sortOrder: number;
  clickCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ContentPostDetail extends ContentPostCard {
  status: ContentPostStatus;
  contentFormat: ContentFormat;
  contentHtml: string;
  contentMarkdown: string | null;
  contentPlain: string;
  coverMediaId: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  seoKeywords: string | null;
  allowComments: boolean;
  scheduledFor: string | null;
  authorId: string;
  categoryId: string | null;
  updatedAt: string;
  deletedAt: string | null;
  tags: ContentTag[];
  gallery: PostGalleryImage[];
  game: GamePostData | null;
  trailers: GameTrailer[];
  downloads: DownloadLink[];
}

export interface PostGalleryWrite {
  mediaId?: string;
  mediaUrl?: string | null;
  caption?: string | null;
  sortOrder?: number;
}

export interface GameTrailerWrite {
  mediaId: string;
  posterMediaId?: string | null;
  posterUrl?: string | null;
  title?: string | null;
  description?: string | null;
  sortOrder?: number;
  featured?: boolean;
}

export interface DownloadLinkWrite {
  kind?: DownloadKind;
  label: string;
  url: string;
  extractionCode?: string | null;
  unzipPassword?: string | null;
  sizeLabel?: string | null;
  note?: string | null;
  sortOrder?: number;
}

export interface GamePostWrite {
  steamAppId?: number | null;
  developer?: string | null;
  publisher?: string | null;
  releaseDate?: string | null;
  isFree?: boolean;
  priceCurrent?: string | null;
  priceOriginal?: string | null;
  discountPercent?: number | null;
  shortDescription?: string | null;
  aboutTheGame?: string | null;
  pcRequirementsMin?: string | null;
  pcRequirementsRec?: string | null;
  supportedLanguages?: readonly string[];
  genres?: readonly string[];
  categories?: readonly string[];
  metacriticScore?: number | null;
  metacriticUrl?: string | null;
  headerMediaId?: string | null;
  capsuleMediaId?: string | null;
  backgroundMediaId?: string | null;
  headerUrl?: string | null;
  capsuleUrl?: string | null;
  backgroundUrl?: string | null;
  websiteUrl?: string | null;
  steamFetchedAt?: string | null;
  steamRaw?: unknown | null;
}

export interface CreateContentPostInput {
  type: ContentPostType;
  authorId: string;
  title: string;
  slug: string;
  status?: ContentPostStatus;
  excerpt?: string | null;
  contentFormat?: ContentFormat;
  contentHtml?: string;
  contentMarkdown?: string | null;
  contentPlain?: string;
  coverMediaId?: string | null;
  coverUrl?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string | null;
  allowComments?: boolean;
  pinned?: boolean;
  nsfw?: boolean;
  publishedAt?: string | null;
  scheduledFor?: string | null;
  categoryId?: string | null;
  tagIds?: readonly string[];
  gallery?: readonly PostGalleryWrite[];
  game?: GamePostWrite;
  trailers?: readonly GameTrailerWrite[];
  downloads?: readonly DownloadLinkWrite[];
}

export interface UpdateContentPostInput {
  authorId?: string;
  title?: string;
  slug?: string;
  status?: ContentPostStatus;
  excerpt?: string | null;
  contentFormat?: ContentFormat;
  contentHtml?: string;
  contentMarkdown?: string | null;
  contentPlain?: string;
  coverMediaId?: string | null;
  coverUrl?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string | null;
  allowComments?: boolean;
  pinned?: boolean;
  nsfw?: boolean;
  publishedAt?: string | null;
  scheduledFor?: string | null;
  categoryId?: string | null;
  tagIds?: readonly string[];
  gallery?: readonly PostGalleryWrite[];
  game?: GamePostWrite;
  trailers?: readonly GameTrailerWrite[];
  downloads?: readonly DownloadLinkWrite[];
}

export interface CreateCategoryInput {
  type: ContentPostType;
  slug: string;
  name: string;
  description?: string | null;
  coverMediaId?: string | null;
  coverUrl?: string | null;
  parentId?: string | null;
  sortOrder?: number;
}

export interface UpdateCategoryInput {
  type?: ContentPostType;
  slug?: string;
  name?: string;
  description?: string | null;
  coverMediaId?: string | null;
  coverUrl?: string | null;
  parentId?: string | null;
  sortOrder?: number;
}

export interface CreateTagInput {
  slug: string;
  name: string;
  description?: string | null;
  backgroundMediaId?: string | null;
  backgroundUrl?: string | null;
  /** Category-compatible alias for the tag page background. */
  coverMediaId?: string | null;
  /** Category-compatible alias for the tag page background. */
  coverUrl?: string | null;
}

export interface UpdateTagInput {
  slug?: string;
  name?: string;
  description?: string | null;
  backgroundMediaId?: string | null;
  backgroundUrl?: string | null;
  /** Category-compatible alias for the tag page background. */
  coverMediaId?: string | null;
  /** Category-compatible alias for the tag page background. */
  coverUrl?: string | null;
}

export interface PublicPostListOptions {
  type?: ContentPostType;
  categorySlug?: string;
  tagSlug?: string;
  authorId?: string;
  search?: string;
  downloadKind?: DownloadKind;
  requireDownload?: boolean;
  hideNsfw?: boolean;
  sort?: PublicPostSort;
  page?: number;
  pageSize?: number;
}

export interface AdminPostListOptions {
  type?: ContentPostType;
  status?: ContentPostStatus;
  categoryId?: string;
  authorId?: string;
  search?: string;
  page?: number;
  pageSize?: number;
  sort?: 'UPDATED' | 'CREATED' | 'PUBLISHED';
}

export interface ContentPostListResult {
  items: ContentPostCard[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}

export interface ListCategoriesOptions {
  type?: ContentPostType;
  publishedOnly?: boolean;
  includeEmpty?: boolean;
  /** Admin list views can opt into chronological creation order. */
  sort?: 'MANUAL' | 'CREATED';
}

export interface ListTagsOptions {
  type?: ContentPostType;
  publishedOnly?: boolean;
  includeEmpty?: boolean;
  query?: string;
  page?: number;
  pageSize?: number;
  /** Admin list views can opt into chronological creation order. */
  sort?: 'POPULAR' | 'CREATED';
}

interface PostCardRow {
  id: string;
  numeric_id: number | null;
  post_type: ContentPostType;
  status: ContentPostStatus;
  title: string;
  slug: string;
  excerpt: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  pinned: number;
  nsfw: number;
  category_id: string | null;
  category_slug: string | null;
  category_name: string | null;
  category_type: ContentPostType | null;
  game_steam_app_id: number | null;
  game_developer: string | null;
  game_release_date: string | null;
  game_website_url: string | null;
  author_id: string;
  author_username: string;
  author_display_name: string;
  author_bio: string | null;
  author_avatar_key: string | null;
  author_avatar_public_url: string | null;
  cover_id: string | null;
  cover_key: string | null;
  cover_public_url: string | null;
  cover_alt: string | null;
  cover_title: string | null;
  cover_width: number | null;
  cover_height: number | null;
  cover_mime: string | null;
  game_icon_id: string | null;
  game_icon_key: string | null;
  game_icon_public_url: string | null;
  game_icon_alt: string | null;
  game_icon_title: string | null;
  game_icon_width: number | null;
  game_icon_height: number | null;
  game_icon_mime: string | null;
  comments_count: number;
  gallery_count: number;
}

interface PostDetailRow extends PostCardRow {
  status: ContentPostStatus;
  content_format: ContentFormat;
  content_html: string;
  content_markdown: string | null;
  content_plain: string;
  cover_media_id: string | null;
  seo_title: string | null;
  seo_description: string | null;
  seo_keywords: string | null;
  allow_comments: number;
  scheduled_for: string | null;
  updated_at: string;
  deleted_at: string | null;
}

interface CategoryRow {
  id: string;
  slug: string;
  name: string;
  content_type: ContentPostType;
  description: string | null;
  cover_media_id: string | null;
  cover_id: string | null;
  cover_key: string | null;
  cover_public_url: string | null;
  cover_alt: string | null;
  cover_title: string | null;
  cover_width: number | null;
  cover_height: number | null;
  cover_mime: string | null;
  parent_id: string | null;
  parent_slug: string | null;
  parent_name: string | null;
  parent_type: ContentPostType | null;
  sort_order: number;
  post_count: number;
  created_at: string;
  updated_at: string;
}

interface TagRow {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  background_media_id: string | null;
  background_id: string | null;
  background_key: string | null;
  background_public_url: string | null;
  background_alt: string | null;
  background_title: string | null;
  background_width: number | null;
  background_height: number | null;
  background_mime: string | null;
  post_count: number;
  created_at: string;
  updated_at: string;
}

interface GalleryRow {
  id: string;
  caption: string | null;
  sort_order: number;
  created_at: string;
  media_id: string;
  media_key: string | null;
  media_public_url: string | null;
  media_alt: string | null;
  media_title: string | null;
  media_width: number | null;
  media_height: number | null;
  media_mime: string | null;
}

interface GameRow {
  steam_app_id: number | null;
  developer: string | null;
  publisher: string | null;
  release_date: string | null;
  is_free: number;
  price_current: string | null;
  price_original: string | null;
  discount_percent: number | null;
  short_description: string | null;
  about_the_game: string | null;
  pc_requirements_min: string | null;
  pc_requirements_rec: string | null;
  supported_languages_json: string;
  genres_json: string;
  categories_json: string;
  metacritic_score: number | null;
  metacritic_url: string | null;
  website_url: string | null;
  steam_fetched_at: string | null;
  steam_raw_json: string | null;
  updated_at: string;
  header_id: string | null;
  header_key: string | null;
  header_public_url: string | null;
  header_alt: string | null;
  header_title: string | null;
  header_width: number | null;
  header_height: number | null;
  header_mime: string | null;
  capsule_id: string | null;
  capsule_key: string | null;
  capsule_public_url: string | null;
  capsule_alt: string | null;
  capsule_title: string | null;
  capsule_width: number | null;
  capsule_height: number | null;
  capsule_mime: string | null;
  background_id: string | null;
  background_key: string | null;
  background_public_url: string | null;
  background_alt: string | null;
  background_title: string | null;
  background_width: number | null;
  background_height: number | null;
  background_mime: string | null;
}

interface TrailerRow {
  id: string;
  title: string | null;
  description: string | null;
  sort_order: number;
  featured: number;
  created_at: string;
  updated_at: string;
  media_id: string;
  media_key: string | null;
  media_public_url: string | null;
  media_alt: string | null;
  media_title: string | null;
  media_width: number | null;
  media_height: number | null;
  media_mime: string | null;
  poster_id: string | null;
  poster_key: string | null;
  poster_public_url: string | null;
  poster_alt: string | null;
  poster_title: string | null;
  poster_width: number | null;
  poster_height: number | null;
  poster_mime: string | null;
}

interface DownloadRow {
  id: string;
  kind: DownloadKind;
  label: string;
  url: string;
  extraction_code: string | null;
  unzip_password: string | null;
  size_label: string | null;
  note: string | null;
  sort_order: number;
  click_count: number;
  created_at: string;
  updated_at: string;
}

function numberValue(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = numberValue(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function mediaUrl(objectKey: string | null, publicUrl: string | null): string | null {
  if (publicUrl) return publicUrl;
  if (!objectKey) return null;
  return `/media/${objectKey.split('/').map(encodeURIComponent).join('/')}`;
}

function mapMedia(input: {
  id: string | null;
  objectKey: string | null;
  publicUrl: string | null;
  alt: string | null;
  title: string | null;
  width: number | null;
  height: number | null;
  mime: string | null;
}): ContentMedia | null {
  const url = mediaUrl(input.objectKey, input.publicUrl);
  if (!input.id || !url || !input.mime) return null;
  return {
    id: input.id,
    url,
    alt: input.alt,
    title: input.title,
    width: nullableNumber(input.width),
    height: nullableNumber(input.height),
    mime: input.mime,
  };
}

function mapCategoryRef(
  row: Pick<PostCardRow, 'category_id' | 'category_slug' | 'category_name' | 'category_type'>,
): ContentCategoryRef | null {
  if (!row.category_id || !row.category_slug || !row.category_name || !row.category_type)
    return null;
  return {
    id: row.category_id,
    slug: row.category_slug,
    name: row.category_name,
    type: row.category_type,
  };
}

function mapAuthor(row: PostCardRow): ContentAuthor {
  return {
    id: row.author_id,
    username: row.author_username,
    displayName: row.author_display_name,
    bio: row.author_bio,
    avatarUrl: mediaUrl(row.author_avatar_key, row.author_avatar_public_url),
  };
}

function mapPostCard(row: PostCardRow): ContentPostCard {
  return {
    id: row.id,
    numericId: nullableNumber(row.numeric_id),
    type: row.post_type,
    status: row.status,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    cover: mapMedia({
      id: row.cover_id,
      objectKey: row.cover_key,
      publicUrl: row.cover_public_url,
      alt: row.cover_alt,
      title: row.cover_title,
      width: row.cover_width,
      height: row.cover_height,
      mime: row.cover_mime,
    }),
    gameIcon: mapMedia({
      id: row.game_icon_id,
      objectKey: row.game_icon_key,
      publicUrl: row.game_icon_public_url,
      alt: row.game_icon_alt,
      title: row.game_icon_title,
      width: row.game_icon_width,
      height: row.game_icon_height,
      mime: row.game_icon_mime,
    }),
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    pinned: toBoolean(row.pinned),
    nsfw: toBoolean(row.nsfw),
    category: mapCategoryRef(row),
    game:
      row.post_type === 'GAME'
        ? {
            steamAppId: nullableNumber(row.game_steam_app_id),
            developer: row.game_developer,
            releaseDate: row.game_release_date,
            websiteUrl: row.game_website_url,
          }
        : null,
    author: mapAuthor(row),
    commentsCount: numberValue(row.comments_count),
    galleryCount: numberValue(row.gallery_count),
  };
}

function mapCategory(row: CategoryRow): ContentCategory {
  const parent =
    row.parent_id && row.parent_slug && row.parent_name && row.parent_type
      ? { id: row.parent_id, slug: row.parent_slug, name: row.parent_name, type: row.parent_type }
      : null;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    type: row.content_type,
    description: row.description,
    cover: mapMedia({
      id: row.cover_id,
      objectKey: row.cover_key,
      publicUrl: row.cover_public_url,
      alt: row.cover_alt,
      title: row.cover_title,
      width: row.cover_width,
      height: row.cover_height,
      mime: row.cover_mime,
    }),
    parentId: row.parent_id,
    parent,
    sortOrder: numberValue(row.sort_order),
    postCount: numberValue(row.post_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTag(row: TagRow): ContentTag {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    background: mapMedia({
      id: row.background_id,
      objectKey: row.background_key,
      publicUrl: row.background_public_url,
      alt: row.background_alt,
      title: row.background_title,
      width: row.background_width,
      height: row.background_height,
      mime: row.background_mime,
    }),
    postCount: numberValue(row.post_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isOneOf<T extends readonly string[]>(value: unknown, allowed: T): value is T[number] {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function assertPostType(value: unknown): ContentPostType {
  if (!isOneOf(value, CONTENT_POST_TYPES)) {
    throw new ContentRepositoryError('Article type must be ARTICLE, GAME, or PHOTO.');
  }
  return value;
}

function assertPostStatus(value: unknown): ContentPostStatus {
  if (!isOneOf(value, CONTENT_POST_STATUSES)) {
    throw new ContentRepositoryError('Invalid article status.');
  }
  return value;
}

function assertContentFormat(value: unknown): ContentFormat {
  if (!isOneOf(value, CONTENT_FORMATS)) {
    throw new ContentRepositoryError('Invalid content format.');
  }
  return value;
}

function assertDownloadKind(value: unknown): DownloadKind {
  if (!isOneOf(value, DOWNLOAD_KINDS)) {
    throw new ContentRepositoryError('Invalid download kind.');
  }
  return value;
}

function requiredText(value: unknown, label: string, maxLength = 500): string {
  if (typeof value !== 'string') throw new ContentRepositoryError(`${label} is required.`);
  const text = value.trim();
  if (!text) throw new ContentRepositoryError(`${label} is required.`);
  if (text.length > maxLength) throw new ContentRepositoryError(`${label} is too long.`);
  return text;
}

function nullableText(value: unknown, maxLength = 10000): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') throw new ContentRepositoryError('Expected text input.');
  const text = value.trim();
  if (text.length > maxLength) throw new ContentRepositoryError('Text input is too long.');
  return text || null;
}

function requiredSlug(value: unknown): string {
  const slug = requiredText(value, 'Slug', 200);
  if (/[\\/?#]/.test(slug)) {
    throw new ContentRepositoryError('Slug cannot include a path separator or URL fragment.');
  }
  return slug;
}

function nullableId(value: unknown, label: string): string | null {
  if (value === null || value === undefined) return null;
  return requiredText(value, label, 128);
}

function optionalDate(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new ContentRepositoryError('Expected an ISO date string.');
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new ContentRepositoryError('Invalid date value.');
  return parsed.toISOString();
}

function integer(
  value: unknown,
  label: string,
  fallback = 0,
  min = -1000000,
  max = 1000000,
): number {
  if (value === undefined || value === null) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new ContentRepositoryError(`Invalid ${label}.`);
  }
  return value;
}

function optionalInteger(value: unknown, label: string, min: number, max: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  return integer(value, label, 0, min, max);
}

function uniqueIds(values: readonly string[] | undefined, label: string): string[] {
  if (!values) return [];
  const ids = values.map((value) => requiredText(value, label, 128));
  if (new Set(ids).size !== ids.length)
    throw new ContentRepositoryError(`${label} cannot contain duplicates.`);
  return ids;
}

function jsonStringArray(value: readonly string[] | undefined, label: string): string {
  if (!value) return '[]';
  const items = value.map((item) => requiredText(item, label, 300));
  return JSON.stringify(items);
}

function parseStringArray(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

function parseJson(value: string | null): unknown | null {
  if (!value) return null;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function steamMediaFromRaw(raw: unknown): Pick<GamePostData, 'screenshots' | 'movies'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { screenshots: [], movies: [] };
  }
  const record = raw as Record<string, unknown>;
  const screenshots = Array.isArray(record.screenshots)
    ? record.screenshots.filter(
        (item): item is { id?: number; path_thumbnail?: string; path_full?: string } =>
          !!item && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
  const movies = Array.isArray(record.movies)
    ? record.movies.filter(
        (
          item,
        ): item is {
          id?: number;
          name?: string;
          thumbnail?: string;
          webm?: { '480'?: string; max?: string };
          mp4?: { '480'?: string; max?: string };
          dash_av1?: string;
          dash_h264?: string;
          hls_h264?: string;
        } => !!item && typeof item === 'object' && !Array.isArray(item),
      )
    : [];
  return { screenshots, movies };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function normalizePage(value: number | undefined): number {
  return integer(value, 'page', 1, 1, 1000000);
}

function normalizePageSize(value: number | undefined): number {
  return integer(value, 'page size', 20, 1, 100);
}

/**
 * 公开列表排序。
 *
 * 末尾的 tie-break 必须用 numeric_id（自增序号）而不是 post.id（UUID）：
 * 批量导入/一次性发布的内容 published_at 完全相同，用 UUID 排序等于随机，
 * 用户看到的就是「最新发布」里顺序乱跳。numeric_id 反映录入先后，新收录的在前。
 */
function postSortSql(sort: PublicPostSort | undefined): string {
  switch (sort) {
    case 'OLDEST':
      return 'post.pinned DESC, COALESCE(post.published_at, post.created_at) ASC, COALESCE(post.numeric_id, 0) ASC';
    case 'MOST_COMMENTED':
      return 'post.pinned DESC, comments_count DESC, COALESCE(post.published_at, post.created_at) DESC, COALESCE(post.numeric_id, 0) DESC';
    case 'LATEST':
    default:
      return 'post.pinned DESC, COALESCE(post.published_at, post.created_at) DESC, COALESCE(post.numeric_id, 0) DESC';
  }
}

const POST_CARD_COLUMNS = `
  post.id, post.numeric_id, post.post_type, post.status, post.title, post.slug, post.excerpt,
  post.published_at, post.created_at, post.updated_at, post.pinned, post.nsfw,
  category.id AS category_id, category.slug AS category_slug,
  category.name AS category_name, category.content_type AS category_type,
  game.steam_app_id AS game_steam_app_id,
  game.developer AS game_developer,
  game.release_date AS game_release_date,
  game.website_url AS game_website_url,
  author.id AS author_id, author.username AS author_username,
  author.display_name AS author_display_name, author.bio AS author_bio,
  avatar.object_key AS author_avatar_key, avatar.public_url AS author_avatar_public_url,
  cover.id AS cover_id, cover.object_key AS cover_key, cover.public_url AS cover_public_url,
  cover.alt_text AS cover_alt, cover.title AS cover_title, cover.width AS cover_width,
  cover.height AS cover_height, cover.mime_type AS cover_mime,
  game_icon.id AS game_icon_id, game_icon.object_key AS game_icon_key,
  game_icon.public_url AS game_icon_public_url, game_icon.alt_text AS game_icon_alt,
  game_icon.title AS game_icon_title, game_icon.width AS game_icon_width,
  game_icon.height AS game_icon_height, game_icon.mime_type AS game_icon_mime,
  (SELECT COUNT(*) FROM comments AS comment
    WHERE comment.post_id = post.id AND comment.status = 'APPROVED') AS comments_count,
  (SELECT COUNT(*) FROM post_images AS image WHERE image.post_id = post.id) AS gallery_count
`;

const POST_DETAIL_COLUMNS = `
  ${POST_CARD_COLUMNS},
  post.status, post.content_format, post.content_html, post.content_markdown,
  post.content_plain, post.cover_media_id, post.seo_title, post.seo_description,
  post.seo_keywords, post.allow_comments, post.scheduled_for, post.updated_at,
  post.deleted_at
`;

function postJoins(): string {
  return `
    FROM posts AS post
    JOIN users AS author ON author.id = post.author_id
    LEFT JOIN categories AS category ON category.id = post.category_id
    LEFT JOIN media_assets AS cover ON cover.id = post.cover_media_id AND cover.deleted_at IS NULL
    LEFT JOIN game_posts AS game ON game.post_id = post.id
    LEFT JOIN media_assets AS game_icon ON game_icon.id = game.capsule_media_id AND game_icon.deleted_at IS NULL
    LEFT JOIN media_assets AS avatar ON avatar.id = author.avatar_media_id AND avatar.deleted_at IS NULL
  `;
}

type SqlValue = string | number | null;

interface SqlFilters {
  clauses: string[];
  values: SqlValue[];
}

function buildPublicPostFilters(input: PublicPostListOptions): SqlFilters {
  const filters: SqlFilters = {
    clauses: ["post.status = 'PUBLISHED'", 'post.deleted_at IS NULL'],
    values: [],
  };

  if (input.type !== undefined) {
    filters.clauses.push('post.post_type = ?');
    filters.values.push(assertPostType(input.type));
  }
  if (input.categorySlug?.trim()) {
    filters.clauses.push(
      'EXISTS (SELECT 1 FROM categories AS filter_category WHERE filter_category.id = post.category_id AND filter_category.slug = ?)',
    );
    filters.values.push(input.categorySlug.trim());
  }
  if (input.tagSlug?.trim()) {
    filters.clauses.push(
      `EXISTS (
        SELECT 1
        FROM post_tags AS filter_post_tag
        JOIN tags AS filter_tag ON filter_tag.id = filter_post_tag.tag_id
        WHERE filter_post_tag.post_id = post.id AND filter_tag.slug = ?
      )`,
    );
    filters.values.push(input.tagSlug.trim());
  }
  if (input.authorId?.trim()) {
    filters.clauses.push('post.author_id = ?');
    filters.values.push(input.authorId.trim());
  }
  if (input.requireDownload || input.downloadKind !== undefined) {
    const downloadConditions = ['download.post_id = post.id'];
    if (input.downloadKind !== undefined) {
      downloadConditions.push('download.kind = ?');
      filters.values.push(assertDownloadKind(input.downloadKind));
    }
    filters.clauses.push(
      `EXISTS (SELECT 1 FROM download_links AS download WHERE ${downloadConditions.join(' AND ')})`,
    );
  }
  if (input.hideNsfw) filters.clauses.push('post.nsfw = 0');

  const search = input.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    filters.clauses.push(`(
      post.title LIKE ? ESCAPE '\\'
      OR post.slug LIKE ? ESCAPE '\\'
      OR COALESCE(post.excerpt, '') LIKE ? ESCAPE '\\'
      OR post.content_plain LIKE ? ESCAPE '\\'
      OR EXISTS (
        SELECT 1 FROM categories AS search_category
        WHERE search_category.id = post.category_id
          AND (search_category.name LIKE ? ESCAPE '\\' OR search_category.slug LIKE ? ESCAPE '\\')
      )
      OR EXISTS (
        SELECT 1
        FROM post_tags AS search_post_tag
        JOIN tags AS search_tag ON search_tag.id = search_post_tag.tag_id
        WHERE search_post_tag.post_id = post.id
          AND (search_tag.name LIKE ? ESCAPE '\\' OR search_tag.slug LIKE ? ESCAPE '\\')
      )
    )`);
    filters.values.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
  }

  return filters;
}

function buildAdminPostFilters(input: AdminPostListOptions): SqlFilters {
  const filters: SqlFilters = { clauses: ['1 = 1'], values: [] };
  if (input.type !== undefined) {
    filters.clauses.push('post.post_type = ?');
    filters.values.push(assertPostType(input.type));
  }
  if (input.status !== undefined) {
    filters.clauses.push('post.status = ?');
    filters.values.push(assertPostStatus(input.status));
  }
  if (input.categoryId?.trim()) {
    filters.clauses.push('post.category_id = ?');
    filters.values.push(input.categoryId.trim());
  }
  if (input.authorId?.trim()) {
    filters.clauses.push('post.author_id = ?');
    filters.values.push(input.authorId.trim());
  }
  const search = input.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    filters.clauses.push(`(
      post.title LIKE ? ESCAPE '\\'
      OR post.slug LIKE ? ESCAPE '\\'
      OR COALESCE(post.excerpt, '') LIKE ? ESCAPE '\\'
      OR post.content_plain LIKE ? ESCAPE '\\'
    )`);
    filters.values.push(pattern, pattern, pattern, pattern);
  }
  return filters;
}

function adminPostSortSql(sort: AdminPostListOptions['sort']): string {
  switch (sort) {
    case 'CREATED':
      return 'post.created_at DESC, post.id DESC';
    case 'PUBLISHED':
      return 'COALESCE(post.published_at, post.created_at) DESC, post.id DESC';
    case 'UPDATED':
      return 'post.updated_at DESC, post.id DESC';
    default:
      // Admin lists default to publication chronology; drafts fall back to created_at.
      return 'COALESCE(post.published_at, post.created_at) DESC, post.id DESC';
  }
}

/** Promote due scheduled posts without relying on a Node cron process. */
export async function publishDuePosts(db: D1Database, limit = 100): Promise<number> {
  const now = utcNow();
  const result = await db
    .prepare(
      `UPDATE posts
       SET status = 'PUBLISHED',
           published_at = COALESCE(scheduled_for, ?),
           scheduled_for = NULL,
           updated_at = ?
       WHERE id IN (
         SELECT id
         FROM posts
         WHERE status = 'SCHEDULED'
           AND scheduled_for IS NOT NULL
           AND scheduled_for <= ?
           AND deleted_at IS NULL
         ORDER BY scheduled_for ASC
         LIMIT ?
       )`,
    )
    .bind(now, now, now, Math.min(500, Math.max(1, limit)))
    .run();
  return numberValue(result.meta.changes);
}

export async function listPublicPosts(
  db: D1Database,
  input: PublicPostListOptions = {},
): Promise<ContentPostListResult> {
  await publishDuePosts(db).catch(() => 0);
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const filters = buildPublicPostFilters(input);
  const where = filters.clauses.join(' AND ');
  const [itemsResult, totalResult] = await db.batch([
    db
      .prepare(
        `SELECT ${POST_CARD_COLUMNS}
         ${postJoins()}
         WHERE ${where}
         ORDER BY ${postSortSql(input.sort)}
         LIMIT ? OFFSET ?`,
      )
      .bind(...filters.values, pageSize, (page - 1) * pageSize),
    db
      .prepare(`SELECT COUNT(*) AS count FROM posts AS post WHERE ${where}`)
      .bind(...filters.values),
  ]);

  const rows = itemsResult.results as unknown as PostCardRow[];
  const countRow = totalResult.results[0] as { count?: unknown } | undefined;
  const total = numberValue(countRow?.count);
  return {
    items: rows.map(mapPostCard),
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total,
  };
}

export async function listAdminPosts(
  db: D1Database,
  input: AdminPostListOptions = {},
): Promise<ContentPostListResult> {
  const page = normalizePage(input.page);
  const pageSize = normalizePageSize(input.pageSize);
  const filters = buildAdminPostFilters(input);
  const where = filters.clauses.join(' AND ');
  const [itemsResult, totalResult] = await db.batch([
    db
      .prepare(
        `SELECT ${POST_CARD_COLUMNS}
         ${postJoins()}
         WHERE ${where}
         ORDER BY ${adminPostSortSql(input.sort)}
         LIMIT ? OFFSET ?`,
      )
      .bind(...filters.values, pageSize, (page - 1) * pageSize),
    db
      .prepare(`SELECT COUNT(*) AS count FROM posts AS post WHERE ${where}`)
      .bind(...filters.values),
  ]);

  const rows = itemsResult.results as unknown as PostCardRow[];
  const countRow = totalResult.results[0] as { count?: unknown } | undefined;
  const total = numberValue(countRow?.count);
  return {
    items: rows.map(mapPostCard),
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total,
  };
}

async function getPostDetailRow(
  db: D1Database,
  predicate: string,
  values: readonly SqlValue[],
): Promise<PostDetailRow | null> {
  return db
    .prepare(`SELECT ${POST_DETAIL_COLUMNS} ${postJoins()} WHERE ${predicate}`)
    .bind(...values)
    .first<PostDetailRow>();
}

function mapGallery(row: GalleryRow): PostGalleryImage | null {
  const media = mapMedia({
    id: row.media_id,
    objectKey: row.media_key,
    publicUrl: row.media_public_url,
    alt: row.media_alt,
    title: row.media_title,
    width: row.media_width,
    height: row.media_height,
    mime: row.media_mime,
  });
  if (!media) return null;
  return {
    id: row.id,
    media,
    caption: row.caption,
    sortOrder: numberValue(row.sort_order),
    createdAt: row.created_at,
  };
}

function mapGame(row: GameRow): GamePostData {
  const steamRaw = parseJson(row.steam_raw_json);
  return {
    steamAppId: nullableNumber(row.steam_app_id),
    developer: row.developer,
    publisher: row.publisher,
    releaseDate: row.release_date,
    isFree: toBoolean(row.is_free),
    priceCurrent: row.price_current,
    priceOriginal: row.price_original,
    discountPercent: nullableNumber(row.discount_percent),
    shortDescription: row.short_description,
    aboutTheGame: row.about_the_game,
    pcRequirementsMin: row.pc_requirements_min,
    pcRequirementsRec: row.pc_requirements_rec,
    supportedLanguages: parseStringArray(row.supported_languages_json),
    genres: parseStringArray(row.genres_json),
    categories: parseStringArray(row.categories_json),
    metacriticScore: nullableNumber(row.metacritic_score),
    metacriticUrl: row.metacritic_url,
    header: mapMedia({
      id: row.header_id,
      objectKey: row.header_key,
      publicUrl: row.header_public_url,
      alt: row.header_alt,
      title: row.header_title,
      width: row.header_width,
      height: row.header_height,
      mime: row.header_mime,
    }),
    capsule: mapMedia({
      id: row.capsule_id,
      objectKey: row.capsule_key,
      publicUrl: row.capsule_public_url,
      alt: row.capsule_alt,
      title: row.capsule_title,
      width: row.capsule_width,
      height: row.capsule_height,
      mime: row.capsule_mime,
    }),
    background: mapMedia({
      id: row.background_id,
      objectKey: row.background_key,
      publicUrl: row.background_public_url,
      alt: row.background_alt,
      title: row.background_title,
      width: row.background_width,
      height: row.background_height,
      mime: row.background_mime,
    }),
    websiteUrl: row.website_url,
    steamFetchedAt: row.steam_fetched_at,
    steamRaw,
    ...steamMediaFromRaw(steamRaw),
    updatedAt: row.updated_at,
  };
}

function mapTrailer(row: TrailerRow): GameTrailer | null {
  const media = mapMedia({
    id: row.media_id,
    objectKey: row.media_key,
    publicUrl: row.media_public_url,
    alt: row.media_alt,
    title: row.media_title,
    width: row.media_width,
    height: row.media_height,
    mime: row.media_mime,
  });
  if (!media) return null;
  return {
    id: row.id,
    media,
    poster: mapMedia({
      id: row.poster_id,
      objectKey: row.poster_key,
      publicUrl: row.poster_public_url,
      alt: row.poster_alt,
      title: row.poster_title,
      width: row.poster_width,
      height: row.poster_height,
      mime: row.poster_mime,
    }),
    title: row.title,
    description: row.description,
    sortOrder: numberValue(row.sort_order),
    featured: toBoolean(row.featured),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapDownload(row: DownloadRow): DownloadLink {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    url: row.url,
    extractionCode: row.extraction_code,
    unzipPassword: row.unzip_password,
    sizeLabel: row.size_label,
    note: row.note,
    sortOrder: numberValue(row.sort_order),
    clickCount: numberValue(row.click_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function imageUrlsFromPostHtml(html: string): string[] {
  const urls: string[] = [];
  const re = /<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(html))) {
    const url = match[1].trim();
    if (/^(?:https?:\/\/|\/)/i.test(url) && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

/** Build a read-only gallery for legacy PHOTO posts whose body still owns the images. */
function fallbackGalleryFromPostHtml(row: PostDetailRow): PostGalleryImage[] {
  if (row.post_type !== 'PHOTO') return [];
  return imageUrlsFromPostHtml(row.content_html).map((url, index) => ({
    id: `body-image-${row.id}-${index}`,
    media: {
      id: `body-media-${row.id}-${index}`,
      url,
      alt: null,
      title: null,
      width: null,
      height: null,
      mime: 'image/*',
    },
    caption: null,
    sortOrder: index,
    createdAt: row.created_at,
  }));
}

async function hydratePostDetail(db: D1Database, row: PostDetailRow): Promise<ContentPostDetail> {
  const [tagsResult, galleryResult, gameResult, trailersResult, downloadsResult] = await db.batch([
    db
      .prepare(
        `SELECT tag.id, tag.slug, tag.name, tag.description, tag.background_media_id,
                tag.created_at, tag.updated_at,
                background.id AS background_id, background.object_key AS background_key,
                background.public_url AS background_public_url, background.alt_text AS background_alt,
                background.title AS background_title, background.width AS background_width,
                background.height AS background_height, background.mime_type AS background_mime,
                (SELECT COUNT(*)
                   FROM post_tags AS tag_post_tag
                   JOIN posts AS tag_post ON tag_post.id = tag_post_tag.post_id
                  WHERE tag_post_tag.tag_id = tag.id AND tag_post.deleted_at IS NULL) AS post_count
         FROM post_tags AS post_tag
         JOIN tags AS tag ON tag.id = post_tag.tag_id
         LEFT JOIN media_assets AS background
           ON background.id = tag.background_media_id AND background.deleted_at IS NULL
         WHERE post_tag.post_id = ?
         ORDER BY tag.name COLLATE NOCASE ASC`,
      )
      .bind(row.id),
    db
      .prepare(
        `SELECT image.id, image.caption, image.sort_order, image.created_at,
                media.id AS media_id, media.object_key AS media_key,
                media.public_url AS media_public_url, media.alt_text AS media_alt,
                media.title AS media_title, media.width AS media_width,
                media.height AS media_height, media.mime_type AS media_mime
         FROM post_images AS image
         JOIN media_assets AS media ON media.id = image.media_id AND media.deleted_at IS NULL
         WHERE image.post_id = ?
         ORDER BY image.sort_order ASC, image.created_at ASC`,
      )
      .bind(row.id),
    db
      .prepare(
        `SELECT game.steam_app_id, game.developer, game.publisher, game.release_date,
                game.is_free, game.price_current, game.price_original, game.discount_percent,
                game.short_description, game.about_the_game, game.pc_requirements_min,
                game.pc_requirements_rec, game.supported_languages_json, game.genres_json,
                game.categories_json, game.metacritic_score, game.metacritic_url,
                game.website_url, game.steam_fetched_at, game.steam_raw_json, game.updated_at,
                header.id AS header_id, header.object_key AS header_key,
                header.public_url AS header_public_url, header.alt_text AS header_alt,
                header.title AS header_title, header.width AS header_width,
                header.height AS header_height, header.mime_type AS header_mime,
                capsule.id AS capsule_id, capsule.object_key AS capsule_key,
                capsule.public_url AS capsule_public_url, capsule.alt_text AS capsule_alt,
                capsule.title AS capsule_title, capsule.width AS capsule_width,
                capsule.height AS capsule_height, capsule.mime_type AS capsule_mime,
                background.id AS background_id, background.object_key AS background_key,
                background.public_url AS background_public_url, background.alt_text AS background_alt,
                background.title AS background_title, background.width AS background_width,
                background.height AS background_height, background.mime_type AS background_mime
         FROM game_posts AS game
         LEFT JOIN media_assets AS header ON header.id = game.header_media_id AND header.deleted_at IS NULL
         LEFT JOIN media_assets AS capsule ON capsule.id = game.capsule_media_id AND capsule.deleted_at IS NULL
         LEFT JOIN media_assets AS background ON background.id = game.background_media_id AND background.deleted_at IS NULL
         WHERE game.post_id = ?`,
      )
      .bind(row.id),
    db
      .prepare(
        `SELECT trailer.id, trailer.title, trailer.description, trailer.sort_order,
                trailer.featured, trailer.created_at, trailer.updated_at,
                media.id AS media_id, media.object_key AS media_key,
                media.public_url AS media_public_url, media.alt_text AS media_alt,
                media.title AS media_title, media.width AS media_width,
                media.height AS media_height, media.mime_type AS media_mime,
                poster.id AS poster_id, poster.object_key AS poster_key,
                poster.public_url AS poster_public_url, poster.alt_text AS poster_alt,
                poster.title AS poster_title, poster.width AS poster_width,
                poster.height AS poster_height, poster.mime_type AS poster_mime
         FROM game_trailers AS trailer
         JOIN media_assets AS media ON media.id = trailer.media_id AND media.deleted_at IS NULL
         LEFT JOIN media_assets AS poster ON poster.id = trailer.poster_media_id AND poster.deleted_at IS NULL
         WHERE trailer.post_id = ?
         ORDER BY trailer.sort_order ASC, trailer.created_at ASC`,
      )
      .bind(row.id),
    db
      .prepare(
        `SELECT id, kind, label, url, extraction_code, unzip_password, size_label,
                note, sort_order, click_count, created_at, updated_at
         FROM download_links
         WHERE post_id = ?
         ORDER BY sort_order ASC, created_at ASC`,
      )
      .bind(row.id),
  ]);

  const card = mapPostCard(row);
  let gallery = (galleryResult.results as unknown as GalleryRow[])
    .map(mapGallery)
    .filter((item): item is PostGalleryImage => item !== null);
  if (gallery.length === 0) gallery = fallbackGalleryFromPostHtml(row);
  const trailers = (trailersResult.results as unknown as TrailerRow[])
    .map(mapTrailer)
    .filter((item): item is GameTrailer => item !== null);
  const gameRow = gameResult.results[0] as unknown as GameRow | undefined;

  return {
    ...card,
    galleryCount: gallery.length,
    status: row.status,
    contentFormat: row.content_format,
    contentHtml: row.content_html,
    contentMarkdown: row.content_markdown,
    contentPlain: row.content_plain,
    coverMediaId: row.cover_media_id,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    seoKeywords: row.seo_keywords,
    allowComments: toBoolean(row.allow_comments),
    scheduledFor: row.scheduled_for,
    authorId: row.author_id,
    categoryId: row.category_id,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    tags: (tagsResult.results as unknown as TagRow[]).map(mapTag),
    gallery,
    game: gameRow ? mapGame(gameRow) : null,
    trailers,
    downloads: (downloadsResult.results as unknown as DownloadRow[]).map(mapDownload),
  };
}

export async function getAdminPostById(
  db: D1Database,
  id: string,
): Promise<ContentPostDetail | null> {
  const postId = id.trim();
  if (!postId) return null;
  const row = await getPostDetailRow(db, 'post.id = ?', [postId]);
  return row ? hydratePostDetail(db, row) : null;
}

export async function getAdminPostBySlug(
  db: D1Database,
  slug: string,
): Promise<ContentPostDetail | null> {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug) return null;
  const row = await getPostDetailRow(db, 'post.slug = ?', [normalizedSlug]);
  return row ? hydratePostDetail(db, row) : null;
}

export async function getPublicPostBySlug(
  db: D1Database,
  slug: string,
): Promise<ContentPostDetail | null> {
  const normalizedSlug = slug.trim();
  if (!normalizedSlug) return null;
  await publishDuePosts(db).catch(() => 0);
  const row = await getPostDetailRow(
    db,
    "post.slug = ? AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL",
    [normalizedSlug],
  );
  if (!row) return null;
  return hydratePostDetail(db, row);
}

export async function getPublicPostByNumericId(
  db: D1Database,
  numericId: number,
): Promise<ContentPostDetail | null> {
  if (!Number.isInteger(numericId) || numericId < 1) return null;
  await publishDuePosts(db).catch(() => 0);
  const row = await getPostDetailRow(
    db,
    "post.numeric_id = ? AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL",
    [numericId],
  );
  if (!row) return null;
  return hydratePostDetail(db, row);
}

const CATEGORY_COLUMNS = `
  category.id, category.slug, category.name, category.content_type, category.description,
  category.cover_media_id, category.parent_id, category.sort_order,
  category.created_at, category.updated_at,
  cover.id AS cover_id, cover.object_key AS cover_key, cover.public_url AS cover_public_url,
  cover.alt_text AS cover_alt, cover.title AS cover_title, cover.width AS cover_width,
  cover.height AS cover_height, cover.mime_type AS cover_mime,
  parent.slug AS parent_slug, parent.name AS parent_name, parent.content_type AS parent_type,
  COUNT(post.id) AS post_count
`;

function categoryQuery(
  postCondition: string,
  where: string,
  having = '',
  sort: ListCategoriesOptions['sort'] = 'MANUAL',
): string {
  const orderBy =
    sort === 'CREATED'
      ? 'category.created_at DESC, category.id DESC'
      : 'category.sort_order ASC, category.name COLLATE NOCASE ASC';
  return `
    SELECT ${CATEGORY_COLUMNS}
    FROM categories AS category
    LEFT JOIN categories AS parent ON parent.id = category.parent_id
    LEFT JOIN media_assets AS cover ON cover.id = category.cover_media_id AND cover.deleted_at IS NULL
    LEFT JOIN posts AS post ON post.category_id = category.id AND ${postCondition}
    WHERE ${where}
    GROUP BY category.id
    ${having}
    ORDER BY ${orderBy}
  `;
}

function categoryPostCondition(publishedOnly: boolean): string {
  return publishedOnly
    ? "post.deleted_at IS NULL AND post.status = 'PUBLISHED'"
    : 'post.deleted_at IS NULL';
}

export async function listCategories(
  db: D1Database,
  options: ListCategoriesOptions = {},
): Promise<ContentCategory[]> {
  const clauses = ['1 = 1'];
  const values: SqlValue[] = [];
  if (options.type !== undefined) {
    clauses.push('category.content_type = ?');
    values.push(assertPostType(options.type));
  }
  const rows = await db
    .prepare(
      categoryQuery(
        categoryPostCondition(Boolean(options.publishedOnly)),
        clauses.join(' AND '),
        options.includeEmpty === false ? 'HAVING COUNT(post.id) > 0' : '',
        options.sort,
      ),
    )
    .bind(...values)
    .all<CategoryRow>();
  return rows.results.map(mapCategory);
}

export async function listPublicCategories(
  db: D1Database,
  type?: ContentPostType,
): Promise<ContentCategory[]> {
  return listCategories(db, { type, publishedOnly: true, includeEmpty: false });
}

async function getCategoryByPredicate(
  db: D1Database,
  predicate: string,
  values: readonly SqlValue[],
): Promise<ContentCategory | null> {
  const row = await db
    .prepare(categoryQuery(categoryPostCondition(false), predicate))
    .bind(...values)
    .first<CategoryRow>();
  return row ? mapCategory(row) : null;
}

export async function getCategoryById(db: D1Database, id: string): Promise<ContentCategory | null> {
  const categoryId = id.trim();
  if (!categoryId) return null;
  return getCategoryByPredicate(db, 'category.id = ?', [categoryId]);
}

export async function getCategoryBySlug(
  db: D1Database,
  slug: string,
): Promise<ContentCategory | null> {
  const categorySlug = slug.trim();
  if (!categorySlug) return null;
  return getCategoryByPredicate(db, 'category.slug = ?', [categorySlug]);
}

export async function getPublicCategoryBySlug(
  db: D1Database,
  slug: string,
): Promise<ContentCategory | null> {
  const categorySlug = slug.trim();
  if (!categorySlug) return null;
  const row = await db
    .prepare(
      categoryQuery(categoryPostCondition(true), 'category.slug = ?', 'HAVING COUNT(post.id) > 0'),
    )
    .bind(categorySlug)
    .first<CategoryRow>();
  return row ? mapCategory(row) : null;
}

interface CategoryStateRow {
  id: string;
  content_type: ContentPostType;
  parent_id: string | null;
}

async function ensureActiveMedia(
  db: D1Database,
  mediaId: string | null | undefined,
  expectedKind?: 'IMAGE' | 'VIDEO',
): Promise<void> {
  if (mediaId === null || mediaId === undefined) return;
  const id = requiredText(mediaId, 'Media ID', 128);
  const row = await db
    .prepare(
      expectedKind
        ? 'SELECT id FROM media_assets WHERE id = ? AND deleted_at IS NULL AND media_kind = ?'
        : 'SELECT id FROM media_assets WHERE id = ? AND deleted_at IS NULL',
    )
    .bind(...(expectedKind ? [id, expectedKind] : [id]))
    .first<{ id: string }>();
  if (!row) {
    throw new ContentRepositoryError(
      'Referenced media does not exist or has the wrong type.',
      'INVALID_RELATION',
    );
  }
}

async function ensureCategoryForPost(
  db: D1Database,
  categoryId: string | null | undefined,
  type: ContentPostType,
): Promise<void> {
  if (categoryId === null || categoryId === undefined) return;
  const id = requiredText(categoryId, 'Category ID', 128);
  const row = await db
    .prepare('SELECT id FROM categories WHERE id = ? AND content_type = ?')
    .bind(id, type)
    .first<{ id: string }>();
  if (!row) {
    throw new ContentRepositoryError(
      'Article category must exist and use the same content type.',
      'INVALID_RELATION',
    );
  }
}

async function ensureTagsExist(db: D1Database, tagIds: readonly string[]): Promise<void> {
  if (tagIds.length === 0) return;
  const placeholders = tagIds.map(() => '?').join(', ');
  const rows = await db
    .prepare(`SELECT id FROM tags WHERE id IN (${placeholders})`)
    .bind(...tagIds)
    .all<{ id: string }>();
  if (rows.results.length !== tagIds.length) {
    throw new ContentRepositoryError('One or more tags do not exist.', 'INVALID_RELATION');
  }
}

async function validateCategoryParent(
  db: D1Database,
  categoryId: string | null,
  contentType: ContentPostType,
  parentId: string | null,
): Promise<void> {
  if (!parentId) return;
  const normalizedParentId = requiredText(parentId, 'Parent category ID', 128);
  if (categoryId && categoryId === normalizedParentId) {
    throw new ContentRepositoryError('A category cannot be its own parent.', 'INVALID_RELATION');
  }
  const parent = await db
    .prepare('SELECT id, content_type FROM categories WHERE id = ?')
    .bind(normalizedParentId)
    .first<{ id: string; content_type: ContentPostType }>();
  if (!parent || parent.content_type !== contentType) {
    throw new ContentRepositoryError(
      'Parent category must use the same content type.',
      'INVALID_RELATION',
    );
  }
  if (!categoryId) return;
  const cycle = await db
    .prepare(
      `WITH RECURSIVE ancestor(id) AS (
         SELECT id FROM categories WHERE id = ?
         UNION
         SELECT category.parent_id
         FROM categories AS category
         JOIN ancestor ON category.id = ancestor.id
         WHERE category.parent_id IS NOT NULL
       )
       SELECT 1 AS has_cycle FROM ancestor WHERE id = ? LIMIT 1`,
    )
    .bind(normalizedParentId, categoryId)
    .first<{ has_cycle: number }>();
  if (cycle) {
    throw new ContentRepositoryError(
      'A category cannot be moved below one of its descendants.',
      'INVALID_RELATION',
    );
  }
}

export async function createCategory(
  db: D1Database,
  input: CreateCategoryInput,
): Promise<ContentCategory> {
  const type = assertPostType(input.type);
  const slug = requiredSlug(input.slug);
  const name = requiredText(input.name, 'Category name', 200);
  const description = nullableText(input.description, 2000);
  const coverMediaId =
    input.coverUrl !== undefined
      ? await resolveImageMediaId(input.coverUrl)
      : nullableId(input.coverMediaId, 'Category cover media ID');
  const parentId = nullableId(input.parentId, 'Parent category ID');
  const sortOrder = integer(input.sortOrder, 'category sort order');
  await Promise.all([
    ensureActiveMedia(db, coverMediaId, 'IMAGE'),
    validateCategoryParent(db, null, type, parentId),
  ]);

  const id = crypto.randomUUID();
  const now = utcNow();
  await db
    .prepare(
      `INSERT INTO categories (
        id, slug, name, content_type, description, cover_media_id, parent_id,
        sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(id, slug, name, type, description, coverMediaId, parentId, sortOrder, now, now)
    .run();
  const category = await getCategoryById(db, id);
  if (!category)
    throw new ContentRepositoryError('Category creation could not be read back.', 'INVALID_STATE');
  return category;
}

export async function updateCategory(
  db: D1Database,
  id: string,
  input: UpdateCategoryInput,
): Promise<ContentCategory | null> {
  const categoryId = id.trim();
  if (!categoryId) return null;
  const existing = await db
    .prepare('SELECT id, content_type, parent_id FROM categories WHERE id = ?')
    .bind(categoryId)
    .first<CategoryStateRow>();
  if (!existing) return null;

  const nextType = input.type === undefined ? existing.content_type : assertPostType(input.type);
  const nextParentId =
    input.parentId === undefined
      ? existing.parent_id
      : nullableId(input.parentId, 'Parent category ID');
  const nextCoverMediaId =
    input.coverUrl !== undefined
      ? await resolveImageMediaId(input.coverUrl)
      : input.coverMediaId === undefined
        ? undefined
        : nullableId(input.coverMediaId, 'Category cover media ID');
  if (nextType !== existing.content_type) {
    const dependency = await db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM posts WHERE category_id = ?) AS post_count,
           (SELECT COUNT(*) FROM categories WHERE parent_id = ?) AS child_count`,
      )
      .bind(categoryId, categoryId)
      .first<{ post_count: unknown; child_count: unknown }>();
    if (numberValue(dependency?.post_count) > 0 || numberValue(dependency?.child_count) > 0) {
      throw new ContentRepositoryError(
        'A category with articles or child categories cannot change content type.',
        'INVALID_STATE',
      );
    }
  }
  await Promise.all([
    nextCoverMediaId === undefined
      ? Promise.resolve()
      : ensureActiveMedia(db, nextCoverMediaId, 'IMAGE'),
    validateCategoryParent(db, categoryId, nextType, nextParentId),
  ]);

  const sets = ['updated_at = ?'];
  const values: SqlValue[] = [utcNow()];
  if (input.type !== undefined) {
    sets.push('content_type = ?');
    values.push(nextType);
  }
  if (input.slug !== undefined) {
    sets.push('slug = ?');
    values.push(requiredSlug(input.slug));
  }
  if (input.name !== undefined) {
    sets.push('name = ?');
    values.push(requiredText(input.name, 'Category name', 200));
  }
  if (input.description !== undefined) {
    sets.push('description = ?');
    values.push(nullableText(input.description, 2000));
  }
  if (input.coverMediaId !== undefined || input.coverUrl !== undefined) {
    sets.push('cover_media_id = ?');
    values.push(nextCoverMediaId ?? null);
  }
  if (input.parentId !== undefined) {
    sets.push('parent_id = ?');
    values.push(nextParentId);
  }
  if (input.sortOrder !== undefined) {
    sets.push('sort_order = ?');
    values.push(integer(input.sortOrder, 'category sort order'));
  }
  await db
    .prepare(`UPDATE categories SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...values, categoryId)
    .run();
  return getCategoryById(db, categoryId);
}

export async function deleteCategory(db: D1Database, id: string): Promise<boolean> {
  const categoryId = id.trim();
  if (!categoryId) return false;
  const result = await db.prepare('DELETE FROM categories WHERE id = ?').bind(categoryId).run();
  return numberValue(result.meta.changes) > 0;
}

function tagQuery(
  postCondition: string,
  where: string,
  having = '',
  sort: ListTagsOptions['sort'] = 'POPULAR',
): string {
  const orderBy =
    sort === 'CREATED'
      ? 'tag.created_at DESC, tag.id DESC'
      : 'post_count DESC, tag.name COLLATE NOCASE ASC';
  return `
    SELECT tag.id, tag.slug, tag.name, tag.description, tag.background_media_id,
           tag.created_at, tag.updated_at,
           background.id AS background_id, background.object_key AS background_key,
           background.public_url AS background_public_url, background.alt_text AS background_alt,
           background.title AS background_title, background.width AS background_width,
           background.height AS background_height, background.mime_type AS background_mime,
           COUNT(post.id) AS post_count
    FROM tags AS tag
    LEFT JOIN media_assets AS background
      ON background.id = tag.background_media_id AND background.deleted_at IS NULL
    LEFT JOIN post_tags AS post_tag ON post_tag.tag_id = tag.id
    LEFT JOIN posts AS post ON post.id = post_tag.post_id AND ${postCondition}
    WHERE ${where}
    GROUP BY tag.id
    ${having}
    ORDER BY ${orderBy}
  `;
}

export async function listTags(
  db: D1Database,
  options: ListTagsOptions = {},
): Promise<{
  items: ContentTag[];
  total: number;
  page: number;
  pageSize: number;
  hasMore: boolean;
}> {
  const page = normalizePage(options.page);
  const pageSize = normalizePageSize(options.pageSize);
  const joinConditions = ['post.deleted_at IS NULL'];
  const joinValues: SqlValue[] = [];
  if (options.publishedOnly) joinConditions.push("post.status = 'PUBLISHED'");
  if (options.type !== undefined) {
    joinConditions.push('post.post_type = ?');
    joinValues.push(assertPostType(options.type));
  }
  const whereConditions = ['1 = 1'];
  const whereValues: SqlValue[] = [];
  if (options.query?.trim()) {
    const pattern = `%${escapeLike(options.query.trim())}%`;
    whereConditions.push("(tag.name LIKE ? ESCAPE '\\' OR tag.slug LIKE ? ESCAPE '\\')");
    whereValues.push(pattern, pattern);
  }
  const where = whereConditions.join(' AND ');
  const joinCondition = joinConditions.join(' AND ');
  const having = options.includeEmpty === false ? 'HAVING COUNT(post.id) > 0' : '';
  const countQuery =
    options.includeEmpty === false
      ? `SELECT COUNT(*) AS count FROM (
           SELECT tag.id
           FROM tags AS tag
           LEFT JOIN post_tags AS post_tag ON post_tag.tag_id = tag.id
           LEFT JOIN posts AS post ON post.id = post_tag.post_id AND ${joinCondition}
           WHERE ${where}
           GROUP BY tag.id
           HAVING COUNT(post.id) > 0
         ) AS matching_tags`
      : `SELECT COUNT(*) AS count FROM tags AS tag WHERE ${where}`;
  const [itemsResult, totalResult] = await db.batch([
    db
      .prepare(`${tagQuery(joinCondition, where, having, options.sort)} LIMIT ? OFFSET ?`)
      .bind(...joinValues, ...whereValues, pageSize, (page - 1) * pageSize),
    db.prepare(countQuery).bind(...joinValues, ...whereValues),
  ]);
  const rows = itemsResult.results as unknown as TagRow[];
  const countRow = totalResult.results[0] as { count?: unknown } | undefined;
  const total = numberValue(countRow?.count);
  return { items: rows.map(mapTag), total, page, pageSize, hasMore: page * pageSize < total };
}

export async function getTagById(db: D1Database, id: string): Promise<ContentTag | null> {
  const tagId = id.trim();
  if (!tagId) return null;
  const row = await db
    .prepare(tagQuery('post.deleted_at IS NULL', 'tag.id = ?'))
    .bind(tagId)
    .first<TagRow>();
  return row ? mapTag(row) : null;
}

export async function getTagBySlug(db: D1Database, slug: string): Promise<ContentTag | null> {
  const tagSlug = slug.trim();
  if (!tagSlug) return null;
  const row = await db
    .prepare(tagQuery('post.deleted_at IS NULL', 'tag.slug = ?'))
    .bind(tagSlug)
    .first<TagRow>();
  return row ? mapTag(row) : null;
}

export async function listHotTags(db: D1Database, limit = 10): Promise<ContentTag[]> {
  const result = await listTags(db, {
    publishedOnly: true,
    includeEmpty: false,
    pageSize: Math.min(100, Math.max(1, limit)),
  });
  return result.items;
}

async function resolveTagBackgroundMediaId(
  input: Pick<
    CreateTagInput | UpdateTagInput,
    'backgroundMediaId' | 'backgroundUrl' | 'coverMediaId' | 'coverUrl'
  >,
): Promise<string | null | undefined> {
  const imageUrl = input.backgroundUrl !== undefined ? input.backgroundUrl : input.coverUrl;
  if (imageUrl !== undefined) return resolveImageMediaId(imageUrl);
  const mediaId =
    input.backgroundMediaId !== undefined ? input.backgroundMediaId : input.coverMediaId;
  return mediaId === undefined ? undefined : nullableId(mediaId, 'Tag background media ID');
}

export async function createTag(db: D1Database, input: CreateTagInput): Promise<ContentTag> {
  const backgroundMediaId = (await resolveTagBackgroundMediaId(input)) ?? null;
  await ensureActiveMedia(db, backgroundMediaId, 'IMAGE');
  const id = crypto.randomUUID();
  const now = utcNow();
  await db
    .prepare(
      `INSERT INTO tags (
         id, slug, name, description, background_media_id, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      requiredSlug(input.slug),
      requiredText(input.name, 'Tag name', 200),
      nullableText(input.description, 2000),
      backgroundMediaId,
      now,
      now,
    )
    .run();
  const tag = await getTagById(db, id);
  if (!tag)
    throw new ContentRepositoryError('Tag creation could not be read back.', 'INVALID_STATE');
  return tag;
}

export async function updateTag(
  db: D1Database,
  id: string,
  input: UpdateTagInput,
): Promise<ContentTag | null> {
  const tagId = id.trim();
  if (!tagId) return null;
  const exists = await db
    .prepare('SELECT id FROM tags WHERE id = ?')
    .bind(tagId)
    .first<{ id: string }>();
  if (!exists) return null;
  const nextBackgroundMediaId = await resolveTagBackgroundMediaId(input);
  if (nextBackgroundMediaId !== undefined) {
    await ensureActiveMedia(db, nextBackgroundMediaId, 'IMAGE');
  }
  const sets = ['updated_at = ?'];
  const values: SqlValue[] = [utcNow()];
  if (input.slug !== undefined) {
    sets.push('slug = ?');
    values.push(requiredSlug(input.slug));
  }
  if (input.name !== undefined) {
    sets.push('name = ?');
    values.push(requiredText(input.name, 'Tag name', 200));
  }
  if (input.description !== undefined) {
    sets.push('description = ?');
    values.push(nullableText(input.description, 2000));
  }
  if (nextBackgroundMediaId !== undefined) {
    sets.push('background_media_id = ?');
    values.push(nextBackgroundMediaId);
  }
  await db
    .prepare(`UPDATE tags SET ${sets.join(', ')} WHERE id = ?`)
    .bind(...values, tagId)
    .run();
  return getTagById(db, tagId);
}

export async function deleteTag(db: D1Database, id: string): Promise<boolean> {
  const tagId = id.trim();
  if (!tagId) return false;
  const result = await db.prepare('DELETE FROM tags WHERE id = ?').bind(tagId).run();
  return numberValue(result.meta.changes) > 0;
}

function booleanInput(value: unknown, label: string, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') throw new ContentRepositoryError(`Invalid ${label}.`);
  return value;
}

function contentText(value: unknown, label: string, fallback = ''): string {
  if (value === undefined) return fallback;
  if (typeof value !== 'string') throw new ContentRepositoryError(`Invalid ${label}.`);
  if (value.length > 2_000_000) throw new ContentRepositoryError(`${label} is too long.`);
  return value;
}

function nullableContentText(value: unknown, label: string): string | null {
  if (value === null || value === undefined) return null;
  const text = contentText(value, label);
  return text || null;
}

function nullableJson(value: unknown, label: string): string | null {
  if (value === null || value === undefined) return null;
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new ContentRepositoryError(`${label} cannot be serialized as JSON.`);
  }
  if (!serialized || serialized.length > 2_000_000) {
    throw new ContentRepositoryError(`${label} must be a bounded JSON value.`);
  }
  return serialized;
}

function downloadUrl(value: unknown): string {
  const url = requiredText(value, 'Download URL', 4000);
  let protocol: string;
  try {
    protocol = new URL(url).protocol.toLowerCase();
  } catch {
    throw new ContentRepositoryError('Download URL is invalid.');
  }
  if (protocol === 'javascript:' || protocol === 'data:' || protocol === 'vbscript:') {
    throw new ContentRepositoryError('Unsafe download URL protocol.');
  }
  return url;
}

interface NormalizedGalleryWrite {
  mediaId: string;
  caption: string | null;
  sortOrder: number;
}

function normalizeGallery(
  input: readonly PostGalleryWrite[] | undefined,
): NormalizedGalleryWrite[] {
  if (!input) return [];
  const mediaIds = new Set<string>();
  return input.map((item, index) => {
    const mediaId = requiredText(item.mediaId, 'Gallery media ID', 128);
    if (mediaIds.has(mediaId))
      throw new ContentRepositoryError('Gallery media cannot contain duplicates.');
    mediaIds.add(mediaId);
    return {
      mediaId,
      caption: nullableText(item.caption, 2000),
      sortOrder: integer(item.sortOrder, 'gallery sort order', index),
    };
  });
}

async function resolveGalleryMediaUrls(
  input: readonly PostGalleryWrite[] | undefined,
  uploaderId?: string | null,
): Promise<readonly PostGalleryWrite[] | undefined> {
  if (!input) return undefined;
  // Keep the number of simultaneous D1 lookups bounded for large PHOTO
  // collections while allowing any gallery size supported by the body limit.
  const resolved: PostGalleryWrite[] = [];
  const concurrency = 16;
  for (let start = 0; start < input.length; start += concurrency) {
    const chunk = input.slice(start, start + concurrency);
    resolved.push(
      ...(await Promise.all(
        chunk.map(async (item) => ({
          ...item,
          mediaId:
            item.mediaUrl !== undefined
              ? ((await resolveImageMediaId(item.mediaUrl, uploaderId)) ?? undefined)
              : item.mediaId,
        })),
      )),
    );
  }
  return resolved;
}

interface NormalizedTrailerWrite {
  mediaId: string;
  posterMediaId: string | null;
  title: string | null;
  description: string | null;
  sortOrder: number;
  featured: boolean;
}

function normalizeTrailers(
  input: readonly GameTrailerWrite[] | undefined,
): NormalizedTrailerWrite[] {
  if (!input) return [];
  if (input.length > 30)
    throw new ContentRepositoryError('A game can contain at most 30 trailers.');
  const mediaIds = new Set<string>();
  return input.map((item, index) => {
    const mediaId = requiredText(item.mediaId, 'Trailer media ID', 128);
    if (mediaIds.has(mediaId))
      throw new ContentRepositoryError('Trailer media cannot contain duplicates.');
    mediaIds.add(mediaId);
    return {
      mediaId,
      posterMediaId: nullableId(item.posterMediaId, 'Trailer poster media ID'),
      title: nullableText(item.title, 500),
      description: nullableText(item.description, 5000),
      sortOrder: integer(item.sortOrder, 'trailer sort order', index),
      featured: booleanInput(item.featured, 'trailer featured flag', index === 0),
    };
  });
}

interface NormalizedDownloadWrite {
  kind: DownloadKind;
  label: string;
  url: string;
  extractionCode: string | null;
  unzipPassword: string | null;
  sizeLabel: string | null;
  note: string | null;
  sortOrder: number;
}

function normalizeDownloads(
  input: readonly DownloadLinkWrite[] | undefined,
): NormalizedDownloadWrite[] {
  if (!input) return [];
  if (input.length > 100)
    throw new ContentRepositoryError('A post can contain at most 100 download links.');
  return input.map((item, index) => ({
    kind: item.kind === undefined ? 'GAME' : assertDownloadKind(item.kind),
    label: requiredText(item.label, 'Download label', 300),
    url: downloadUrl(item.url),
    extractionCode: nullableText(item.extractionCode, 300),
    unzipPassword: nullableText(item.unzipPassword, 300),
    sizeLabel: nullableText(item.sizeLabel, 100),
    note: nullableText(item.note, 5000),
    sortOrder: integer(item.sortOrder, 'download sort order', index),
  }));
}

interface NormalizedGameWrite {
  steamAppId: number | null;
  developer: string | null;
  publisher: string | null;
  releaseDate: string | null;
  isFree: boolean;
  priceCurrent: string | null;
  priceOriginal: string | null;
  discountPercent: number | null;
  shortDescription: string | null;
  aboutTheGame: string | null;
  pcRequirementsMin: string | null;
  pcRequirementsRec: string | null;
  supportedLanguagesJson: string;
  genresJson: string;
  categoriesJson: string;
  metacriticScore: number | null;
  metacriticUrl: string | null;
  headerMediaId: string | null;
  capsuleMediaId: string | null;
  backgroundMediaId: string | null;
  websiteUrl: string | null;
  steamFetchedAt: string | null;
  steamRawJson: string | null;
}

function normalizeGameForCreate(input: GamePostWrite | undefined): NormalizedGameWrite {
  const value = input ?? {};
  return {
    steamAppId: optionalInteger(value.steamAppId, 'Steam app ID', 1, 2_147_483_647),
    developer: nullableText(value.developer, 500),
    publisher: nullableText(value.publisher, 500),
    releaseDate: nullableText(value.releaseDate, 100),
    isFree: booleanInput(value.isFree, 'free flag', false),
    priceCurrent: nullableText(value.priceCurrent, 100),
    priceOriginal: nullableText(value.priceOriginal, 100),
    discountPercent: optionalInteger(value.discountPercent, 'discount percent', 0, 100),
    shortDescription: nullableText(value.shortDescription, 10_000),
    aboutTheGame: nullableText(value.aboutTheGame, 500_000),
    pcRequirementsMin: nullableText(value.pcRequirementsMin, 100_000),
    pcRequirementsRec: nullableText(value.pcRequirementsRec, 100_000),
    supportedLanguagesJson: jsonStringArray(value.supportedLanguages, 'supported language'),
    genresJson: jsonStringArray(value.genres, 'game genre'),
    categoriesJson: jsonStringArray(value.categories, 'game category'),
    metacriticScore: optionalInteger(value.metacriticScore, 'Metacritic score', 0, 100),
    metacriticUrl: nullableText(value.metacriticUrl, 2000),
    headerMediaId: nullableId(value.headerMediaId, 'Header media ID'),
    capsuleMediaId: nullableId(value.capsuleMediaId, 'Capsule media ID'),
    backgroundMediaId: nullableId(value.backgroundMediaId, 'Background media ID'),
    websiteUrl: nullableText(value.websiteUrl, 2000),
    steamFetchedAt: optionalDate(value.steamFetchedAt),
    steamRawJson: nullableJson(value.steamRaw, 'Steam data'),
  };
}

async function resolveGameMediaUrls(
  input: GamePostWrite | undefined,
  uploaderId?: string | null,
): Promise<GamePostWrite | undefined> {
  if (!input) return undefined;
  const [headerMediaId, capsuleMediaId, backgroundMediaId] = await Promise.all([
    input.headerUrl !== undefined
      ? resolveImageMediaId(input.headerUrl, uploaderId)
      : Promise.resolve(input.headerMediaId),
    input.capsuleUrl !== undefined
      ? resolveImageMediaId(input.capsuleUrl, uploaderId)
      : Promise.resolve(input.capsuleMediaId),
    input.backgroundUrl !== undefined
      ? resolveImageMediaId(input.backgroundUrl, uploaderId)
      : Promise.resolve(input.backgroundMediaId),
  ]);
  return { ...input, headerMediaId, capsuleMediaId, backgroundMediaId };
}

async function validateGallery(
  db: D1Database,
  gallery: readonly NormalizedGalleryWrite[],
): Promise<void> {
  const ids = gallery.map((item) => item.mediaId);
  const chunkSize = 80;
  for (let start = 0; start < ids.length; start += chunkSize) {
    const chunk = ids.slice(start, start + chunkSize);
    if (chunk.length === 0) continue;
    const placeholders = chunk.map(() => '?').join(', ');
    const rows = await db
      .prepare(
        `SELECT id FROM media_assets
         WHERE deleted_at IS NULL AND media_kind = 'IMAGE' AND id IN (${placeholders})`,
      )
      .bind(...chunk)
      .all<{ id: string }>();
    const found = new Set(rows.results.map((row) => row.id));
    const missing = chunk.find((id) => !found.has(id));
    if (missing) {
      throw new ContentRepositoryError(
        `Referenced media does not exist or has the wrong type: ${missing}.`,
        'INVALID_RELATION',
      );
    }
  }
}

async function validateTrailers(
  db: D1Database,
  trailers: readonly NormalizedTrailerWrite[],
): Promise<void> {
  await Promise.all(
    trailers.flatMap((item) => [
      ensureActiveMedia(db, item.mediaId, 'VIDEO'),
      ensureActiveMedia(db, item.posterMediaId, 'IMAGE'),
    ]),
  );
}

async function validateGameMedia(
  db: D1Database,
  game: Pick<NormalizedGameWrite, 'headerMediaId' | 'capsuleMediaId' | 'backgroundMediaId'>,
): Promise<void> {
  await Promise.all([
    ensureActiveMedia(db, game.headerMediaId, 'IMAGE'),
    ensureActiveMedia(db, game.capsuleMediaId, 'IMAGE'),
    ensureActiveMedia(db, game.backgroundMediaId, 'IMAGE'),
  ]);
}

async function ensureAuthorExists(db: D1Database, authorId: string): Promise<void> {
  const row = await db
    .prepare('SELECT id FROM users WHERE id = ?')
    .bind(authorId)
    .first<{ id: string }>();
  if (!row) throw new ContentRepositoryError('Article author does not exist.', 'INVALID_RELATION');
}

interface PostLifecycle {
  status: ContentPostStatus;
  publishedAt: string | null;
  scheduledFor: string | null;
  deletedAt: string | null;
}

function resolveCreateLifecycle(input: CreateContentPostInput, now: string): PostLifecycle {
  const status = input.status === undefined ? 'DRAFT' : assertPostStatus(input.status);
  let publishedAt = optionalDate(input.publishedAt);
  let scheduledFor = optionalDate(input.scheduledFor);
  if (status === 'PUBLISHED') {
    publishedAt ??= now;
    scheduledFor = null;
  } else if (status === 'SCHEDULED') {
    if (!scheduledFor)
      throw new ContentRepositoryError('Scheduled posts need a scheduled time.', 'INVALID_STATE');
    publishedAt = null;
  } else {
    scheduledFor = null;
  }
  return { status, publishedAt, scheduledFor, deletedAt: status === 'TRASH' ? now : null };
}

interface ExistingPostState {
  id: string;
  post_type: ContentPostType;
  status: ContentPostStatus;
  published_at: string | null;
  scheduled_for: string | null;
  deleted_at: string | null;
  author_id: string;
}

function resolveUpdateLifecycle(
  existing: ExistingPostState,
  input: UpdateContentPostInput,
  now: string,
): PostLifecycle {
  const status = input.status === undefined ? existing.status : assertPostStatus(input.status);
  let publishedAt =
    input.publishedAt === undefined ? existing.published_at : optionalDate(input.publishedAt);
  let scheduledFor =
    input.scheduledFor === undefined ? existing.scheduled_for : optionalDate(input.scheduledFor);
  let deletedAt = existing.deleted_at;
  if (status === 'PUBLISHED') {
    publishedAt ??= now;
    scheduledFor = null;
  } else if (status === 'SCHEDULED') {
    if (!scheduledFor)
      throw new ContentRepositoryError('Scheduled posts need a scheduled time.', 'INVALID_STATE');
    publishedAt = null;
  } else {
    scheduledFor = null;
  }
  if (status === 'TRASH') {
    deletedAt ??= now;
  } else if (existing.status === 'TRASH') {
    deletedAt = null;
  }
  return { status, publishedAt, scheduledFor, deletedAt };
}

function tagStatements(
  db: D1Database,
  postId: string,
  tagIds: readonly string[],
  now: string,
): D1PreparedStatement[] {
  return tagIds.map((tagId) =>
    db
      .prepare('INSERT INTO post_tags (post_id, tag_id, created_at) VALUES (?, ?, ?)')
      .bind(postId, tagId, now),
  );
}

function galleryStatements(
  db: D1Database,
  postId: string,
  gallery: readonly NormalizedGalleryWrite[],
  now: string,
): D1PreparedStatement[] {
  return gallery.map((item) =>
    db
      .prepare(
        'INSERT INTO post_images (id, post_id, media_id, caption, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(crypto.randomUUID(), postId, item.mediaId, item.caption, item.sortOrder, now),
  );
}

function trailerStatements(
  db: D1Database,
  postId: string,
  trailers: readonly NormalizedTrailerWrite[],
  now: string,
): D1PreparedStatement[] {
  return trailers.map((item) =>
    db
      .prepare(
        `INSERT INTO game_trailers (
          id, post_id, media_id, poster_media_id, title, description, sort_order,
          featured, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        postId,
        item.mediaId,
        item.posterMediaId,
        item.title,
        item.description,
        item.sortOrder,
        item.featured ? 1 : 0,
        now,
        now,
      ),
  );
}

function downloadStatements(
  db: D1Database,
  postId: string,
  downloads: readonly NormalizedDownloadWrite[],
  now: string,
): D1PreparedStatement[] {
  return downloads.map((item) =>
    db
      .prepare(
        `INSERT INTO download_links (
          id, post_id, kind, label, url, extraction_code, unzip_password,
          size_label, note, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        postId,
        item.kind,
        item.label,
        item.url,
        item.extractionCode,
        item.unzipPassword,
        item.sizeLabel,
        item.note,
        item.sortOrder,
        now,
        now,
      ),
  );
}

export async function createPost(
  db: D1Database,
  input: CreateContentPostInput,
): Promise<ContentPostDetail> {
  const type = assertPostType(input.type);
  const authorId = requiredText(input.authorId, 'Author ID', 128);
  const title = requiredText(input.title, 'Article title', 500);
  const slug = requiredSlug(input.slug);
  const now = utcNow();
  const lifecycle = resolveCreateLifecycle(input, now);
  const contentFormat =
    input.contentFormat === undefined ? 'HTML' : assertContentFormat(input.contentFormat);
  const contentHtml = contentText(input.contentHtml, 'HTML content');
  const contentMarkdown = nullableContentText(input.contentMarkdown, 'Markdown content');
  const contentPlain = contentText(input.contentPlain, 'Plain text content', contentMarkdown ?? '');
  const coverMediaId =
    input.coverUrl !== undefined
      ? await resolveImageMediaId(input.coverUrl, authorId)
      : nullableId(input.coverMediaId, 'Cover media ID');
  const categoryId = nullableId(input.categoryId, 'Category ID');
  const tagIds = uniqueIds(input.tagIds, 'Tag ID');
  const gallery = normalizeGallery(await resolveGalleryMediaUrls(input.gallery, authorId));
  const trailers = normalizeTrailers(input.trailers);
  const downloads = normalizeDownloads(input.downloads);
  const resolvedGame = type === 'GAME' ? await resolveGameMediaUrls(input.game, authorId) : null;
  const game = type === 'GAME' ? normalizeGameForCreate(resolvedGame ?? undefined) : null;

  if (type === 'GAME' && gallery.length > 0) {
    throw new ContentRepositoryError(
      'Gallery images belong to PHOTO articles.',
      'INVALID_RELATION',
    );
  }
  if (type !== 'GAME' && (input.game !== undefined || trailers.length > 0)) {
    throw new ContentRepositoryError(
      'GAME metadata and trailers belong to GAME articles.',
      'INVALID_RELATION',
    );
  }
  if (type === 'ARTICLE' && (gallery.length > 0 || downloads.length > 0)) {
    throw new ContentRepositoryError(
      'Gallery images and download sources belong to PHOTO or GAME articles.',
      'INVALID_RELATION',
    );
  }

  await Promise.all([
    ensureAuthorExists(db, authorId),
    ensureCategoryForPost(db, categoryId, type),
    ensureActiveMedia(db, coverMediaId, 'IMAGE'),
    ensureTagsExist(db, tagIds),
    validateGallery(db, gallery),
    validateTrailers(db, trailers),
    ...(game ? [validateGameMedia(db, game)] : []),
  ]);

  const postId = crypto.randomUUID();
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO posts (
          id, post_type, status, title, slug, excerpt, content_format,
          content_html, content_markdown, content_plain, cover_media_id,
          seo_title, seo_description, seo_keywords, allow_comments, pinned,
          nsfw, published_at, scheduled_for, author_id, category_id,
          created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        postId,
        type,
        lifecycle.status,
        title,
        slug,
        nullableText(input.excerpt, 20_000),
        contentFormat,
        contentHtml,
        contentMarkdown,
        contentPlain,
        coverMediaId,
        nullableText(input.seoTitle, 500),
        nullableText(input.seoDescription, 2000),
        nullableText(input.seoKeywords, 2000),
        booleanInput(input.allowComments, 'comments flag', true) ? 1 : 0,
        booleanInput(input.pinned, 'pinned flag', false) ? 1 : 0,
        booleanInput(input.nsfw, 'NSFW flag', false) ? 1 : 0,
        lifecycle.publishedAt,
        lifecycle.scheduledFor,
        authorId,
        categoryId,
        now,
        now,
        lifecycle.deletedAt,
      ),
  ];

  if (game) {
    statements.push(
      db
        .prepare(
          `INSERT INTO game_posts (
            post_id, steam_app_id, developer, publisher, release_date, is_free,
            price_current, price_original, discount_percent, short_description,
            about_the_game, pc_requirements_min, pc_requirements_rec,
            supported_languages_json, genres_json, categories_json, metacritic_score,
            metacritic_url, header_media_id, capsule_media_id, background_media_id,
            website_url, steam_fetched_at, steam_raw_json, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          postId,
          game.steamAppId,
          game.developer,
          game.publisher,
          game.releaseDate,
          game.isFree ? 1 : 0,
          game.priceCurrent,
          game.priceOriginal,
          game.discountPercent,
          game.shortDescription,
          game.aboutTheGame,
          game.pcRequirementsMin,
          game.pcRequirementsRec,
          game.supportedLanguagesJson,
          game.genresJson,
          game.categoriesJson,
          game.metacriticScore,
          game.metacriticUrl,
          game.headerMediaId,
          game.capsuleMediaId,
          game.backgroundMediaId,
          game.websiteUrl,
          game.steamFetchedAt,
          game.steamRawJson,
          now,
        ),
    );
  }
  statements.push(...tagStatements(db, postId, tagIds, now));
  statements.push(...galleryStatements(db, postId, gallery, now));
  statements.push(...trailerStatements(db, postId, trailers, now));
  statements.push(...downloadStatements(db, postId, downloads, now));
  await runStatementBatches(db, statements);

  const post = await getAdminPostById(db, postId);
  if (!post)
    throw new ContentRepositoryError('Article creation could not be read back.', 'INVALID_STATE');
  return post;
}

async function validateGamePatchMedia(db: D1Database, game: GamePostWrite): Promise<void> {
  await Promise.all([
    ensureActiveMedia(db, game.headerMediaId, 'IMAGE'),
    ensureActiveMedia(db, game.capsuleMediaId, 'IMAGE'),
    ensureActiveMedia(db, game.backgroundMediaId, 'IMAGE'),
  ]);
}

function gamePatchStatements(
  db: D1Database,
  postId: string,
  input: GamePostWrite,
  now: string,
): D1PreparedStatement[] {
  const sets = ['updated_at = ?'];
  const values: SqlValue[] = [now];
  if (input.steamAppId !== undefined) {
    sets.push('steam_app_id = ?');
    values.push(optionalInteger(input.steamAppId, 'Steam app ID', 1, 2_147_483_647));
  }
  if (input.developer !== undefined) {
    sets.push('developer = ?');
    values.push(nullableText(input.developer, 500));
  }
  if (input.publisher !== undefined) {
    sets.push('publisher = ?');
    values.push(nullableText(input.publisher, 500));
  }
  if (input.releaseDate !== undefined) {
    sets.push('release_date = ?');
    values.push(nullableText(input.releaseDate, 100));
  }
  if (input.isFree !== undefined) {
    sets.push('is_free = ?');
    values.push(booleanInput(input.isFree, 'free flag', false) ? 1 : 0);
  }
  if (input.priceCurrent !== undefined) {
    sets.push('price_current = ?');
    values.push(nullableText(input.priceCurrent, 100));
  }
  if (input.priceOriginal !== undefined) {
    sets.push('price_original = ?');
    values.push(nullableText(input.priceOriginal, 100));
  }
  if (input.discountPercent !== undefined) {
    sets.push('discount_percent = ?');
    values.push(optionalInteger(input.discountPercent, 'discount percent', 0, 100));
  }
  if (input.shortDescription !== undefined) {
    sets.push('short_description = ?');
    values.push(nullableText(input.shortDescription, 10_000));
  }
  if (input.aboutTheGame !== undefined) {
    sets.push('about_the_game = ?');
    values.push(nullableText(input.aboutTheGame, 500_000));
  }
  if (input.pcRequirementsMin !== undefined) {
    sets.push('pc_requirements_min = ?');
    values.push(nullableText(input.pcRequirementsMin, 100_000));
  }
  if (input.pcRequirementsRec !== undefined) {
    sets.push('pc_requirements_rec = ?');
    values.push(nullableText(input.pcRequirementsRec, 100_000));
  }
  if (input.supportedLanguages !== undefined) {
    sets.push('supported_languages_json = ?');
    values.push(jsonStringArray(input.supportedLanguages, 'supported language'));
  }
  if (input.genres !== undefined) {
    sets.push('genres_json = ?');
    values.push(jsonStringArray(input.genres, 'game genre'));
  }
  if (input.categories !== undefined) {
    sets.push('categories_json = ?');
    values.push(jsonStringArray(input.categories, 'game category'));
  }
  if (input.metacriticScore !== undefined) {
    sets.push('metacritic_score = ?');
    values.push(optionalInteger(input.metacriticScore, 'Metacritic score', 0, 100));
  }
  if (input.metacriticUrl !== undefined) {
    sets.push('metacritic_url = ?');
    values.push(nullableText(input.metacriticUrl, 2000));
  }
  if (input.headerMediaId !== undefined) {
    sets.push('header_media_id = ?');
    values.push(nullableId(input.headerMediaId, 'Header media ID'));
  }
  if (input.capsuleMediaId !== undefined) {
    sets.push('capsule_media_id = ?');
    values.push(nullableId(input.capsuleMediaId, 'Capsule media ID'));
  }
  if (input.backgroundMediaId !== undefined) {
    sets.push('background_media_id = ?');
    values.push(nullableId(input.backgroundMediaId, 'Background media ID'));
  }
  if (input.websiteUrl !== undefined) {
    sets.push('website_url = ?');
    values.push(nullableText(input.websiteUrl, 2000));
  }
  if (input.steamFetchedAt !== undefined) {
    sets.push('steam_fetched_at = ?');
    values.push(optionalDate(input.steamFetchedAt));
  }
  if (input.steamRaw !== undefined) {
    sets.push('steam_raw_json = ?');
    values.push(nullableJson(input.steamRaw, 'Steam data'));
  }
  return [
    db
      .prepare('INSERT OR IGNORE INTO game_posts (post_id, updated_at) VALUES (?, ?)')
      .bind(postId, now),
    db
      .prepare(`UPDATE game_posts SET ${sets.join(', ')} WHERE post_id = ?`)
      .bind(...values, postId),
  ];
}

export async function updatePost(
  db: D1Database,
  id: string,
  input: UpdateContentPostInput,
): Promise<ContentPostDetail | null> {
  const postId = id.trim();
  if (!postId) return null;
  const existing = await db
    .prepare(
      `SELECT id, post_type, status, published_at, scheduled_for, deleted_at, author_id
       FROM posts WHERE id = ?`,
    )
    .bind(postId)
    .first<ExistingPostState>();
  if (!existing) return null;

  const type = assertPostType(existing.post_type);
  const now = utcNow();
  const lifecycle = resolveUpdateLifecycle(existing, input, now);
  const tagIds = input.tagIds === undefined ? undefined : uniqueIds(input.tagIds, 'Tag ID');
  const gallery =
    input.gallery === undefined
      ? undefined
      : normalizeGallery(await resolveGalleryMediaUrls(input.gallery, existing.author_id));
  const trailers = input.trailers === undefined ? undefined : normalizeTrailers(input.trailers);
  const downloads = input.downloads === undefined ? undefined : normalizeDownloads(input.downloads);

  if (type === 'GAME' && gallery && gallery.length > 0) {
    throw new ContentRepositoryError(
      'Gallery images belong to PHOTO articles.',
      'INVALID_RELATION',
    );
  }
  if (type !== 'GAME' && (input.game !== undefined || (trailers && trailers.length > 0))) {
    throw new ContentRepositoryError(
      'GAME metadata and trailers belong to GAME articles.',
      'INVALID_RELATION',
    );
  }
  if (
    type === 'ARTICLE' &&
    ((gallery && gallery.length > 0) || (downloads && downloads.length > 0))
  ) {
    throw new ContentRepositoryError(
      'Gallery images and download sources belong to PHOTO or GAME articles.',
      'INVALID_RELATION',
    );
  }

  const nextAuthorId =
    input.authorId === undefined ? undefined : requiredText(input.authorId, 'Author ID', 128);
  const nextCategoryId =
    input.categoryId === undefined ? undefined : nullableId(input.categoryId, 'Category ID');
  const nextCoverMediaId =
    input.coverUrl !== undefined
      ? await resolveImageMediaId(input.coverUrl, existing.author_id)
      : input.coverMediaId === undefined
        ? undefined
        : nullableId(input.coverMediaId, 'Cover media ID');
  const resolvedGame =
    input.game === undefined
      ? undefined
      : await resolveGameMediaUrls(input.game, existing.author_id);
  await Promise.all([
    nextAuthorId ? ensureAuthorExists(db, nextAuthorId) : Promise.resolve(),
    nextCategoryId === undefined
      ? Promise.resolve()
      : ensureCategoryForPost(db, nextCategoryId, type),
    nextCoverMediaId === undefined
      ? Promise.resolve()
      : ensureActiveMedia(db, nextCoverMediaId, 'IMAGE'),
    tagIds === undefined ? Promise.resolve() : ensureTagsExist(db, tagIds),
    gallery === undefined ? Promise.resolve() : validateGallery(db, gallery),
    trailers === undefined ? Promise.resolve() : validateTrailers(db, trailers),
    resolvedGame === undefined ? Promise.resolve() : validateGamePatchMedia(db, resolvedGame),
  ]);

  const sets = ['updated_at = ?'];
  const values: SqlValue[] = [now];
  if (input.authorId !== undefined) {
    sets.push('author_id = ?');
    values.push(nextAuthorId ?? null);
  }
  if (input.title !== undefined) {
    sets.push('title = ?');
    values.push(requiredText(input.title, 'Article title', 500));
  }
  if (input.slug !== undefined) {
    sets.push('slug = ?');
    values.push(requiredSlug(input.slug));
  }
  if (input.excerpt !== undefined) {
    sets.push('excerpt = ?');
    values.push(nullableText(input.excerpt, 20_000));
  }
  if (input.contentFormat !== undefined) {
    sets.push('content_format = ?');
    values.push(assertContentFormat(input.contentFormat));
  }
  if (input.contentHtml !== undefined) {
    sets.push('content_html = ?');
    values.push(contentText(input.contentHtml, 'HTML content'));
  }
  if (input.contentMarkdown !== undefined) {
    sets.push('content_markdown = ?');
    values.push(nullableContentText(input.contentMarkdown, 'Markdown content'));
  }
  if (input.contentPlain !== undefined) {
    sets.push('content_plain = ?');
    values.push(contentText(input.contentPlain, 'Plain text content'));
  }
  if (input.coverMediaId !== undefined || input.coverUrl !== undefined) {
    sets.push('cover_media_id = ?');
    values.push(nextCoverMediaId ?? null);
  }
  if (input.seoTitle !== undefined) {
    sets.push('seo_title = ?');
    values.push(nullableText(input.seoTitle, 500));
  }
  if (input.seoDescription !== undefined) {
    sets.push('seo_description = ?');
    values.push(nullableText(input.seoDescription, 2000));
  }
  if (input.seoKeywords !== undefined) {
    sets.push('seo_keywords = ?');
    values.push(nullableText(input.seoKeywords, 2000));
  }
  if (input.allowComments !== undefined) {
    sets.push('allow_comments = ?');
    values.push(booleanInput(input.allowComments, 'comments flag', true) ? 1 : 0);
  }
  if (input.pinned !== undefined) {
    sets.push('pinned = ?');
    values.push(booleanInput(input.pinned, 'pinned flag', false) ? 1 : 0);
  }
  if (input.nsfw !== undefined) {
    sets.push('nsfw = ?');
    values.push(booleanInput(input.nsfw, 'NSFW flag', false) ? 1 : 0);
  }
  if (input.categoryId !== undefined) {
    sets.push('category_id = ?');
    values.push(nextCategoryId ?? null);
  }
  if (
    input.status !== undefined ||
    input.publishedAt !== undefined ||
    input.scheduledFor !== undefined
  ) {
    sets.push('status = ?', 'published_at = ?', 'scheduled_for = ?', 'deleted_at = ?');
    values.push(
      lifecycle.status,
      lifecycle.publishedAt,
      lifecycle.scheduledFor,
      lifecycle.deletedAt,
    );
  }

  const statements: D1PreparedStatement[] = [
    db.prepare(`UPDATE posts SET ${sets.join(', ')} WHERE id = ?`).bind(...values, postId),
  ];
  if (tagIds !== undefined) {
    statements.push(db.prepare('DELETE FROM post_tags WHERE post_id = ?').bind(postId));
    statements.push(...tagStatements(db, postId, tagIds, now));
  }
  if (gallery !== undefined) {
    statements.push(db.prepare('DELETE FROM post_images WHERE post_id = ?').bind(postId));
    statements.push(...galleryStatements(db, postId, gallery, now));
  }
  if (trailers !== undefined) {
    statements.push(db.prepare('DELETE FROM game_trailers WHERE post_id = ?').bind(postId));
    statements.push(...trailerStatements(db, postId, trailers, now));
  }
  if (downloads !== undefined) {
    statements.push(db.prepare('DELETE FROM download_links WHERE post_id = ?').bind(postId));
    statements.push(...downloadStatements(db, postId, downloads, now));
  }
  if (resolvedGame !== undefined)
    statements.push(...gamePatchStatements(db, postId, resolvedGame, now));
  await runStatementBatches(db, statements);
  return getAdminPostById(db, postId);
}

export async function setPostStatus(
  db: D1Database,
  id: string,
  status: ContentPostStatus,
  options: { publishedAt?: string | null; scheduledFor?: string | null } = {},
): Promise<ContentPostDetail | null> {
  return updatePost(db, id, { status, ...options });
}

export async function trashPost(db: D1Database, id: string): Promise<ContentPostDetail | null> {
  return updatePost(db, id, { status: 'TRASH' });
}

export async function restorePost(
  db: D1Database,
  id: string,
  status: Exclude<ContentPostStatus, 'TRASH'> = 'DRAFT',
): Promise<ContentPostDetail | null> {
  return updatePost(db, id, { status });
}

export async function deletePostPermanently(db: D1Database, id: string): Promise<boolean> {
  const postId = id.trim();
  if (!postId) return false;
  const result = await db.prepare('DELETE FROM posts WHERE id = ?').bind(postId).run();
  return numberValue(result.meta.changes) > 0;
}

// Public-facing read models live here so Worker routes never need the legacy
// Prisma schema merely to render content pages.
export interface PublicAuthorProfile extends ContentAuthor {
  numericId: number | null;
  bannerUrl: string | null;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  status: 'ACTIVE' | 'BANNED' | 'PENDING';
  createdAt: string;
}

export interface PublicAuthorStats {
  posts: number;
  comments: number;
}

export interface PublicAuthorComment {
  id: string;
  content: string;
  status: 'APPROVED' | 'PENDING';
  createdAt: string;
  post: Pick<ContentPostCard, 'numericId' | 'title' | 'type' | 'cover'>;
}

export type PublicAuthorSort = 'NEWEST' | 'OLDEST' | 'COMMENTED';
export type PublicAuthorFeed = 'POSTS';

export interface ArchiveMonth {
  yearMonth: string;
  count: number;
}

export interface DownloadRankingItem {
  post: ContentPostCard;
  downloads: number;
}

function publicAuthorSortSql(sort: PublicAuthorSort): string {
  switch (sort) {
    case 'OLDEST':
      return 'COALESCE(post.published_at, post.created_at) ASC, post.id ASC';
    case 'COMMENTED':
      return 'comments_count DESC, COALESCE(post.published_at, post.created_at) DESC, post.id DESC';
    case 'NEWEST':
    default:
      return postSortSql('LATEST');
  }
}

export async function listPublicCategoryTags(
  db: D1Database,
  categoryId: string,
  options: { hideNsfw?: boolean; limit?: number } = {},
): Promise<ContentTag[]> {
  const limit = Math.min(50, Math.max(1, options.limit ?? 12));
  const nsfw = options.hideNsfw ? ' AND post.nsfw = 0' : '';
  const rows = await db
    .prepare(
      `SELECT tag.id, tag.slug, tag.name, tag.description, tag.background_media_id,
              tag.created_at, tag.updated_at,
              background.id AS background_id, background.object_key AS background_key,
              background.public_url AS background_public_url, background.alt_text AS background_alt,
              background.title AS background_title, background.width AS background_width,
              background.height AS background_height, background.mime_type AS background_mime,
              COUNT(post_tag.post_id) AS post_count
       FROM tags AS tag
       JOIN post_tags AS post_tag ON post_tag.tag_id = tag.id
       JOIN posts AS post ON post.id = post_tag.post_id
       LEFT JOIN media_assets AS background
         ON background.id = tag.background_media_id AND background.deleted_at IS NULL
       WHERE post.category_id = ? AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL${nsfw}
       GROUP BY tag.id
       ORDER BY post_count DESC, tag.name COLLATE NOCASE ASC
       LIMIT ?`,
    )
    .bind(categoryId, limit)
    .all<TagRow>();
  return rows.results.map(mapTag);
}

export async function getPublicAuthorByUsername(
  db: D1Database,
  username: string,
): Promise<PublicAuthorProfile | null> {
  const normalized = username.trim();
  if (!normalized) return null;
  const row = await db
    .prepare(
      `SELECT user.id, user.numeric_id, user.username, user.display_name, user.bio,
              user.role, user.status, user.created_at,
              avatar.object_key AS avatar_key, avatar.public_url AS avatar_public_url,
              banner.object_key AS banner_key, banner.public_url AS banner_public_url
       FROM users AS user
       LEFT JOIN media_assets AS avatar ON avatar.id = user.avatar_media_id AND avatar.deleted_at IS NULL
       LEFT JOIN media_assets AS banner ON banner.id = user.banner_media_id AND banner.deleted_at IS NULL
       WHERE user.username = ?`,
    )
    .bind(normalized)
    .first<{
      id: string;
      numeric_id: number | null;
      username: string;
      display_name: string;
      bio: string | null;
      role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
      status: 'ACTIVE' | 'BANNED' | 'PENDING';
      created_at: string;
      avatar_key: string | null;
      avatar_public_url: string | null;
      banner_key: string | null;
      banner_public_url: string | null;
    }>();
  if (!row || row.status === 'BANNED') return null;
  return {
    id: row.id,
    numericId: nullableNumber(row.numeric_id),
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: mediaUrl(row.avatar_key, row.avatar_public_url),
    bannerUrl: mediaUrl(row.banner_key, row.banner_public_url),
    role: row.role,
    status: row.status,
    createdAt: row.created_at,
  };
}

export async function getPublicAuthorStats(
  db: D1Database,
  authorId: string,
  options: { hideNsfw?: boolean } = {},
): Promise<PublicAuthorStats> {
  const nsfw = options.hideNsfw ? ' AND post.nsfw = 0' : '';
  const [postResult, commentResult] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS posts
       FROM posts AS post
       WHERE post.author_id = ? AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL${nsfw}`,
      )
      .bind(authorId),
    db
      .prepare(
        `SELECT COUNT(*) AS comments
       FROM comments AS comment
       JOIN posts AS post ON post.id = comment.post_id
       WHERE post.author_id = ? AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL${nsfw}`,
      )
      .bind(authorId),
  ]);
  const posts = postResult.results[0] as { posts?: unknown } | undefined;
  const comments = commentResult.results[0] as { comments?: unknown } | undefined;
  return {
    posts: numberValue(posts?.posts),
    comments: numberValue(comments?.comments),
  };
}

export async function listPublicAuthorPosts(
  db: D1Database,
  authorId: string,
  input: {
    feed?: PublicAuthorFeed;
    type?: ContentPostType;
    sort?: PublicAuthorSort;
    hideNsfw?: boolean;
    limit?: number;
  } = {},
): Promise<ContentPostCard[]> {
  await publishDuePosts(db).catch(() => 0);
  const limit = Math.min(100, Math.max(1, input.limit ?? 60));
  const clauses = ["post.status = 'PUBLISHED'", 'post.deleted_at IS NULL'];
  const values: SqlValue[] = [];
  clauses.push('post.author_id = ?');
  values.push(authorId);
  if (input.type) {
    clauses.push('post.post_type = ?');
    values.push(assertPostType(input.type));
  }
  if (input.hideNsfw) clauses.push('post.nsfw = 0');
  const sort = input.sort ?? 'NEWEST';
  const order = publicAuthorSortSql(sort);
  const result = await db
    .prepare(
      `SELECT ${POST_CARD_COLUMNS} ${postJoins()}
     WHERE ${clauses.join(' AND ')} ORDER BY ${order} LIMIT ?`,
    )
    .bind(...values, limit)
    .all<PostCardRow>();
  return result.results.map(mapPostCard);
}

export async function listPublicAuthorComments(
  db: D1Database,
  authorId: string,
  options: { oldest?: boolean; hideNsfw?: boolean; limit?: number } = {},
): Promise<PublicAuthorComment[]> {
  const limit = Math.min(100, Math.max(1, options.limit ?? 60));
  const nsfw = options.hideNsfw ? ' AND post.nsfw = 0' : '';
  const result = await db
    .prepare(
      `SELECT comment.id, comment.content, comment.status, comment.created_at,
            post.numeric_id, post.title, post.post_type,
            cover.id AS cover_id, cover.object_key AS cover_key, cover.public_url AS cover_public_url,
            cover.alt_text AS cover_alt, cover.title AS cover_title, cover.width AS cover_width,
            cover.height AS cover_height, cover.mime_type AS cover_mime
     FROM comments AS comment
     JOIN posts AS post ON post.id = comment.post_id
     LEFT JOIN media_assets AS cover ON cover.id = post.cover_media_id AND cover.deleted_at IS NULL
     WHERE comment.author_id = ? AND comment.status IN ('APPROVED', 'PENDING')
       AND post.status = 'PUBLISHED' AND post.deleted_at IS NULL${nsfw}
     ORDER BY comment.created_at ${options.oldest ? 'ASC' : 'DESC'} LIMIT ?`,
    )
    .bind(authorId, limit)
    .all<{
      id: string;
      content: string;
      status: 'APPROVED' | 'PENDING';
      created_at: string;
      numeric_id: number | null;
      title: string;
      post_type: ContentPostType;
      cover_id: string | null;
      cover_key: string | null;
      cover_public_url: string | null;
      cover_alt: string | null;
      cover_title: string | null;
      cover_width: number | null;
      cover_height: number | null;
      cover_mime: string | null;
    }>();
  return result.results.map((row) => ({
    id: row.id,
    content: row.content,
    status: row.status,
    createdAt: row.created_at,
    post: {
      numericId: nullableNumber(row.numeric_id),
      title: row.title,
      type: row.post_type,
      cover: mapMedia({
        id: row.cover_id,
        objectKey: row.cover_key,
        publicUrl: row.cover_public_url,
        alt: row.cover_alt,
        title: row.cover_title,
        width: row.cover_width,
        height: row.cover_height,
        mime: row.cover_mime,
      }),
    },
  }));
}

export async function listPublicArchiveMonths(db: D1Database): Promise<ArchiveMonth[]> {
  await publishDuePosts(db).catch(() => 0);
  const result = await db
    .prepare(
      `SELECT strftime('%Y-%m', published_at) AS year_month, COUNT(*) AS count
     FROM posts WHERE status = 'PUBLISHED' AND deleted_at IS NULL AND published_at IS NOT NULL
     GROUP BY year_month ORDER BY year_month DESC`,
    )
    .all<{ year_month: string; count: unknown }>();
  return result.results
    .filter((row) => /^\d{4}-\d{2}$/.test(row.year_month))
    .map((row) => ({ yearMonth: row.year_month, count: numberValue(row.count) }));
}

export async function listPublicArchivePosts(
  db: D1Database,
  year: number,
  month: number,
  options: { hideNsfw?: boolean } = {},
): Promise<ContentPostCard[]> {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return [];
  const nsfw = options.hideNsfw ? ' AND post.nsfw = 0' : '';
  const result = await db
    .prepare(
      `SELECT ${POST_CARD_COLUMNS} ${postJoins()}
     WHERE post.status = 'PUBLISHED' AND post.deleted_at IS NULL
       AND strftime('%Y', post.published_at) = ? AND strftime('%m', post.published_at) = ?${nsfw}
     ORDER BY post.pinned DESC, post.published_at DESC, post.id DESC`,
    )
    .bind(String(year).padStart(4, '0'), String(month).padStart(2, '0'))
    .all<PostCardRow>();
  return result.results.map(mapPostCard);
}

export async function listPublicDownloadRanking(
  db: D1Database,
  type?: ContentPostType,
  limit = 50,
): Promise<{ items: DownloadRankingItem[]; totalDownloads: number }> {
  await publishDuePosts(db).catch(() => 0);
  const normalizedLimit = Math.min(100, Math.max(1, limit));
  const typeFilter = type ? ' AND post.post_type = ?' : '';
  const values: SqlValue[] = type ? [assertPostType(type)] : [];
  const [itemsResult, totalResult] = await db.batch([
    db
      .prepare(
        `SELECT ${POST_CARD_COLUMNS}, COALESCE(SUM(download.click_count), 0) AS downloads
       ${postJoins()} JOIN download_links AS download ON download.post_id = post.id
       WHERE post.status = 'PUBLISHED' AND post.deleted_at IS NULL AND post.nsfw = 0${typeFilter}
       GROUP BY post.id HAVING downloads > 0
       ORDER BY downloads DESC, post.id DESC LIMIT ?`,
      )
      .bind(...values, normalizedLimit),
    db.prepare('SELECT COALESCE(SUM(click_count), 0) AS total FROM download_links'),
  ]);
  const rows = itemsResult.results as unknown as Array<PostCardRow & { downloads: unknown }>;
  const total = totalResult.results[0] as { total?: unknown } | undefined;
  return {
    items: rows.map((row) => ({ post: mapPostCard(row), downloads: numberValue(row.downloads) })),
    totalDownloads: numberValue(total?.total),
  };
}

/**
 * Keeps route handlers and server components from repeatedly passing the same
 * D1 binding while retaining an explicit binding API for tests and jobs.
 */
export function createContentRepository(db: D1Database) {
  return {
    publishDuePosts: (limit?: number) => publishDuePosts(db, limit),
    listPublicPosts: (input?: PublicPostListOptions) => listPublicPosts(db, input),
    listAdminPosts: (input?: AdminPostListOptions) => listAdminPosts(db, input),
    getPublicPostBySlug: (slug: string) => getPublicPostBySlug(db, slug),
    getPublicPostByNumericId: (numericId: number) => getPublicPostByNumericId(db, numericId),
    getAdminPostById: (id: string) => getAdminPostById(db, id),
    getAdminPostBySlug: (slug: string) => getAdminPostBySlug(db, slug),
    createPost: (input: CreateContentPostInput) => createPost(db, input),
    updatePost: (id: string, input: UpdateContentPostInput) => updatePost(db, id, input),
    setPostStatus: (
      id: string,
      status: ContentPostStatus,
      options?: { publishedAt?: string | null; scheduledFor?: string | null },
    ) => setPostStatus(db, id, status, options),
    trashPost: (id: string) => trashPost(db, id),
    restorePost: (id: string, status?: Exclude<ContentPostStatus, 'TRASH'>) =>
      restorePost(db, id, status),
    deletePostPermanently: (id: string) => deletePostPermanently(db, id),
    listCategories: (options?: ListCategoriesOptions) => listCategories(db, options),
    listPublicCategories: (type?: ContentPostType) => listPublicCategories(db, type),
    getCategoryById: (id: string) => getCategoryById(db, id),
    getCategoryBySlug: (slug: string) => getCategoryBySlug(db, slug),
    getPublicCategoryBySlug: (slug: string) => getPublicCategoryBySlug(db, slug),
    createCategory: (input: CreateCategoryInput) => createCategory(db, input),
    updateCategory: (id: string, input: UpdateCategoryInput) => updateCategory(db, id, input),
    deleteCategory: (id: string) => deleteCategory(db, id),
    listTags: (options?: ListTagsOptions) => listTags(db, options),
    listHotTags: (limit?: number) => listHotTags(db, limit),
    getTagById: (id: string) => getTagById(db, id),
    getTagBySlug: (slug: string) => getTagBySlug(db, slug),
    createTag: (input: CreateTagInput) => createTag(db, input),
    updateTag: (id: string, input: UpdateTagInput) => updateTag(db, id, input),
    deleteTag: (id: string) => deleteTag(db, id),
    listPublicCategoryTags: (
      categoryId: string,
      options?: { hideNsfw?: boolean; limit?: number },
    ) => listPublicCategoryTags(db, categoryId, options),
    getPublicAuthorByUsername: (username: string) => getPublicAuthorByUsername(db, username),
    getPublicAuthorStats: (authorId: string, options?: { hideNsfw?: boolean }) =>
      getPublicAuthorStats(db, authorId, options),
    listPublicAuthorPosts: (
      authorId: string,
      input?: {
        feed?: PublicAuthorFeed;
        type?: ContentPostType;
        sort?: PublicAuthorSort;
        hideNsfw?: boolean;
        limit?: number;
      },
    ) => listPublicAuthorPosts(db, authorId, input),
    listPublicAuthorComments: (
      authorId: string,
      options?: { oldest?: boolean; hideNsfw?: boolean; limit?: number },
    ) => listPublicAuthorComments(db, authorId, options),
    listPublicArchiveMonths: () => listPublicArchiveMonths(db),
    listPublicArchivePosts: (year: number, month: number, options?: { hideNsfw?: boolean }) =>
      listPublicArchivePosts(db, year, month, options),
    listPublicDownloadRanking: (type?: ContentPostType, limit?: number) =>
      listPublicDownloadRanking(db, type, limit),
  };
}

export type ContentRepository = ReturnType<typeof createContentRepository>;

export async function getContentRepository(): Promise<ContentRepository> {
  return createContentRepository(await getD1Database());
}
