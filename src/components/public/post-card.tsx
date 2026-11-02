'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Pin,
  Images,
  Settings,
  ShieldAlert,
  Calendar,
  FileText,
} from 'lucide-react';
import type { PostCardItem } from '@/lib/post';
import { postUrl } from '@/lib/url';
import { MediaImage } from './media-image';
import { GameResourceCard } from './game-resource-card';

/**
 * 访客 NSFW 状态：
 *  - `guest` — 未登录访客；按规则上层应已过滤 NSFW，但卡片层兜底也会蒙板并提示登录
 *  - `restricted` — 已登录但未在 /user/privacy 开启 NSFW；卡片蒙板 + 提示去隐私设置开启
 *  - `allowed` — 已登录且开启 NSFW；正常显示，仅右上角加 18+ 角标
 */
export type ViewerNsfw = 'guest' | 'restricted' | 'allowed';

/**
 * 文章卡片，按 type 渲染三种风格：
 *
 * - ARTICLE：文章信息卡，突出标题、摘要与发布时间
 * - PHOTO：仅封面图 + 右上角张数角标，悬浮时底部蒙版浮现标题
 * - GAME：封面图 + 底部信息块（标题、作者、统计）
 *
 * NSFW 规则（无 sessionStorage 同意，全部由后端 viewer 状态决定）：
 *  - 文章 `nsfw=false` → 直接渲染
 *  - viewer=allowed → 渲染 + 18+ 角标
 *  - viewer=restricted → 蒙板 + 「前往用户中心开启 NSFW」按钮
 *  - viewer=guest → 蒙板 + 「登录后开启 NSFW」按钮（兜底，正常情况上层已过滤）
 */
export function PostCard({
  post,
  viewer = 'guest',
}: {
  post: PostCardItem;
  viewer?: ViewerNsfw;
}) {
  const href = postUrl(post.numericId);
  const inner =
    post.type === 'ARTICLE' ? (
      <ArticleCard post={post} href={href} />
    ) : post.type === 'PHOTO' ? (
      <PhotoCard post={post} href={href} />
    ) : (
      <GameCard post={post} href={href} />
    );
  if (!post.nsfw) return inner;
  if (viewer === 'allowed') {
    return (
      <div className="relative">
        {inner}
        <span
          className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-destructive/85 px-2 py-0.5 text-[10px] font-semibold text-white shadow ring-1 ring-white/20 backdrop-blur"
          title="NSFW 内容"
        >
          <ShieldAlert className="h-3 w-3" />
          18+
        </span>
      </div>
    );
  }
  return <NsfwLockedCard inner={inner} viewer={viewer} />;
}

function ArticleCard({ post, href }: { post: PostCardItem; href: string }) {
  return (
    <Link
      href={href}
      className="group flex h-full min-h-40 overflow-hidden rounded-2xl border border-border/50 bg-card/90 shadow-card-soft transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/35 hover:shadow-card-float"
    >
      {post.coverUrl ? (
        <div className="hidden w-2/5 shrink-0 overflow-hidden bg-muted/40 sm:block">
          <MediaImage
            src={post.coverUrl}
            alt={post.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
      ) : (
        <div className="hidden w-2/5 shrink-0 place-items-center bg-primary/[0.07] text-primary sm:grid">
          <FileText className="h-9 w-9" />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col p-4">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium text-foreground/55">
          <span className="inline-flex items-center gap-1 text-primary">
            <FileText className="h-3 w-3" />
            {post.category?.name ?? '普通文章'}
          </span>
          {post.publishedAt && (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {new Date(post.publishedAt).toLocaleDateString('zh-CN')}
            </span>
          )}
          {post.pinned && <Pin className="h-3 w-3 text-primary" aria-label="置顶" />}
        </div>
        <h3 className="mt-2 line-clamp-2 font-display text-base font-semibold leading-snug text-foreground transition-colors group-hover:text-primary">
          {post.title}
        </h3>
        <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-foreground/65">
          {post.excerpt || '点击阅读全文'}
        </p>
        <span className="mt-auto pt-3 text-[11px] font-medium text-primary/85 transition-colors group-hover:text-primary">
          阅读全文
        </span>
      </div>
    </Link>
  );
}

function NsfwLockedCard({
  inner,
  viewer,
}: {
  inner: React.ReactNode;
  viewer: 'guest' | 'restricted';
}) {
  return (
    <div className="relative h-full overflow-hidden rounded-2xl">
      {/* 底层模糊原图，避免空白；用 select-none + pointer-events-none 阻止误点 */}
      <div className="pointer-events-none h-full select-none [&_img]:!blur-[24px] [&_img]:!scale-110 [&_*]:!opacity-60">
        {inner}
      </div>
      {/* 顶层提示 */}
      <div className="absolute inset-0 grid place-items-center bg-black/65 p-4 text-center text-white backdrop-blur-md">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-destructive/85 px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-white/30">
            <ShieldAlert className="h-3 w-3" />
            NSFW · 18+
          </span>
          <p className="mt-2 max-w-[220px] text-xs leading-relaxed text-white/85">
            {viewer === 'restricted'
              ? '该内容标记为 NSFW；请前往「用户中心 → 隐私设置」开启「允许查看 NSFW 内容」'
              : '该内容标记为 NSFW；登录账户后可在「用户中心」开启查看权限'}
          </p>
          {viewer === 'restricted' ? (
            <Link
              href="/user/privacy"
              onClick={(e) => e.stopPropagation()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-medium text-white ring-1 ring-white/30 transition hover:bg-white/30"
            >
              <Settings className="h-3 w-3" />
              前往用户中心开启
            </Link>
          ) : (
            <Link
              href="/login"
              onClick={(e) => e.stopPropagation()}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-medium text-white ring-1 ring-white/30 transition hover:bg-white/30"
            >
              登录账户
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

function PhotoCard({ post, href }: { post: PostCardItem; href: string }) {
  return (
    <Link
      href={href}
      className="group relative block overflow-hidden rounded-2xl bg-card shadow-card-soft transition-all duration-300 hover:-translate-y-0.5 hover:shadow-card-float"
    >
      <div className="aspect-[3/4] overflow-hidden">
        {post.coverUrl ? (
          <MediaImage
            src={post.coverUrl}
            alt={post.title}
            loading="lazy"
            className="block h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="grid h-full place-items-center bg-gradient-to-br from-sakura-100 to-fuji-100 dark:from-sumi-700 dark:to-sumi-800">
            <Images className="h-12 w-12 text-foreground/30" />
          </div>
        )}
      </div>

      {/* 右上角：图集张数 */}
      {post.galleryCount > 0 && (
        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white shadow ring-1 ring-white/20 backdrop-blur">
          <Images className="h-3 w-3" />
          {post.galleryCount}
        </span>
      )}

      {/* 置顶图标 */}
      {post.pinned && (
        <span
          className="absolute left-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-primary/85 text-primary-foreground shadow ring-1 ring-white/20 backdrop-blur"
          aria-label="置顶"
        >
          <Pin className="h-3 w-3" />
        </span>
      )}

      {/* 悬浮蒙版 + 标题 */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 translate-y-2 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100"
      >
        <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-white drop-shadow">
          {post.title}
        </h3>
      </div>
    </Link>
  );
}

function GameCard({ post, href }: { post: PostCardItem; href: string }) {
  return (
    <div className="relative h-full">
      <GameResourceCard
        title={post.title}
        coverUrl={post.coverUrl}
        iconUrl={post.iconUrl}
        identifier={post.game?.steamAppId ? `AppID ${post.game.steamAppId}` : 'AppID 未填写'}
        category={
          post.category
            ? { name: post.category.name, href: `/category/${post.category.slug}` }
            : null
        }
        steamAppId={post.game?.steamAppId}
        releaseDate={post.game?.releaseDate}
        developer={post.game?.developer}
        href={href}
        downloadHref={href}
        emptyLabel="暂无下载资源"
      />
      {post.pinned && (
        <span
          className="pointer-events-none absolute left-2 top-2 z-10 grid h-6 w-6 place-items-center rounded-full bg-primary/85 text-primary-foreground shadow ring-1 ring-white/20 backdrop-blur"
          aria-label="置顶"
        >
          <Pin className="h-3 w-3" />
        </span>
      )}
    </div>
  );
}
