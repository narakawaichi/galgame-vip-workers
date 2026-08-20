'use client';

import { FormEvent, useEffect, useRef, useState, ReactNode } from 'react';
import Link from 'next/link';
import {
  CornerDownRight,
  Crown,
  Eye,
  EyeOff,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Send,
  Shield,
  Sparkles,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiGet, apiPost, api, apiDelete, ApiError } from '@/lib/fetcher';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { cn } from '@/lib/utils';
import { EmojiPicker } from './emoji-picker';
import { MediaImage } from './media-image';

interface CommentItem {
  id: string;
  content: string;
  createdAt: string;
  editedAt: string | null;
  pinned: boolean;
  isPrivate: boolean;
  isPostAuthor: boolean;
  parentId: string | null;
  author: {
    id: string;
    username: string;
    displayName: string;
    avatarUrl: string | null;
    role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  } | null;
}

interface MeShape {
  id: string;
  username: string;
  displayName: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  avatarUrl: string | null;
}

interface ListMeta {
  postAuthorId: string | null;
  viewer: { id: string; role: 'USER' | 'ADMIN' | 'SUPER_ADMIN'; isPostAuthor: boolean; isAdmin: boolean } | null;
}

interface Props {
  slug: string;
  allowComment: boolean;
  needLogin: boolean;
}

/**
 * 文章评论区（重设计）
 *
 * 视觉特点：
 *  - 顶部计数条：MessageCircle 图标 + 「评论 · N」+ 主题色发光底
 *  - 输入卡片：半透明 + ring + emoji 工具栏 + 字数实时显示
 *  - 评论卡片：圆角 + hover 提升 + 置顶/作者/管理员/私密 chip 角标
 *  - 子回复缩进 + 左侧主题色细线连接（视觉层次）
 *  - 行内回复 / 编辑表单复用 InlineEditor
 *  - 操作菜单（更多）：置顶 / 私密 / 编辑 / 驳回 / 删除（按权限筛）
 *
 * 功能特点：
 *  - emoji 表情选择器：在光标处插入
 *  - 评论删除已修复 — 后端会级联删除子回复
 *  - 一层嵌套：更深的回复都归到该层 root.parent.id 下，避免无限缩进
 */
export function CommentsSection({ slug, allowComment, needLogin }: Props) {
  const confirm = useConfirm();
  const [items, setItems] = useState<CommentItem[]>([]);
  const [meta, setMeta] = useState<ListMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [me, setMe] = useState<MeShape | null>(null);

  // 顶层输入框
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const topTextareaRef = useRef<HTMLTextAreaElement>(null);

  // 子项交互状态
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const replyTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const editTextareaRef = useRef<HTMLTextAreaElement>(null);

  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    let abort = false;
    Promise.all([
      apiGet<{ items: CommentItem[]; meta: ListMeta }>(
        `/api/public/posts/${slug}/comments`,
      ),
      apiGet<MeShape | null>(`/api/auth/me`).catch(() => null),
    ])
      .then(([list, user]) => {
        if (abort) return;
        setItems(list.items);
        setMeta(list.meta);
        setMe(user);
      })
      .catch((e) => {
        if (!abort) console.error(e);
      })
      .finally(() => !abort && setLoading(false));
    return () => {
      abort = true;
    };
  }, [slug]);

  async function submit(e: FormEvent, opts: { parentId?: string | null } = {}) {
    e.preventDefault();
    const text = (opts.parentId ? replyContent : content).trim();
    if (!text) return;
    setSubmitting(true);
    try {
      const created = await apiPost<CommentItem>(
        `/api/public/posts/${slug}/comments`,
        { content: text, parentId: opts.parentId ?? null },
      );
      setItems((arr) => [created, ...arr]);
      if (opts.parentId) {
        setReplyContent('');
        setReplyTo(null);
      } else {
        setContent('');
      }
      toast.success('评论已提交');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  }

  async function patch(id: string, body: Record<string, unknown>, msg: string) {
    setSavingId(id);
    try {
      const updated = await api<CommentItem>(`/api/public/comments/${id}`, {
        method: 'PATCH',
        body,
      });
      if (body.status === 'REJECTED') {
        setItems((arr) => arr.filter((c) => c.id !== id));
      } else {
        setItems((arr) =>
          arr.map((c) =>
            c.id === id ? { ...c, ...updated, isPostAuthor: c.isPostAuthor } : c,
          ),
        );
      }
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '操作失败');
    } finally {
      setSavingId(null);
    }
  }

  async function reject(c: CommentItem) {
    const okConfirm = await confirm({
      title: '驳回该评论？',
      description: '驳回后对所有人不可见，可在后台恢复。',
      tone: 'warning',
      confirmText: '驳回',
    });
    if (!okConfirm) return;
    await patch(c.id, { status: 'REJECTED' }, '已驳回');
  }

  async function remove(id: string) {
    const okConfirm = await confirm({
      title: '删除该评论？',
      description: '此操作会同时删除所有回复，且不可撤销。',
      tone: 'danger',
      confirmText: '删除',
    });
    if (!okConfirm) return;
    setSavingId(id);
    try {
      const res = await apiDelete<{ id: string; removed: number }>(`/api/public/comments/${id}`);
      // 同步前端：删除该评论 + 所有 parentId === id 的回复
      setItems((arr) => arr.filter((c) => c.id !== id && c.parentId !== id));
      toast.success(
        res.removed > 1 ? `已删除 1 条评论 + ${res.removed - 1} 条回复` : '已删除',
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '删除失败');
    } finally {
      setSavingId(null);
    }
  }

  /** 在指定 textarea 当前光标位置插入文本，并触发 React state 更新 */
  function insertAtCursor(
    ref: React.RefObject<HTMLTextAreaElement | null>,
    setter: (v: string) => void,
    current: string,
    text: string,
  ) {
    const el = ref.current;
    if (!el) {
      setter(current + text);
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = current.slice(0, start) + text + current.slice(end);
    setter(next);
    // 等 React 重渲染后把光标移到插入点之后
    requestAnimationFrame(() => {
      if (!ref.current) return;
      const pos = start + text.length;
      ref.current.focus();
      ref.current.setSelectionRange(pos, pos);
    });
  }

  // ── 构建评论树（一层嵌套；更深层级也按 parent.id 归到 1 级回复） ──
  const roots = items.filter((c) => !c.parentId);
  const childrenOf: Record<string, CommentItem[]> = {};
  for (const c of items) {
    if (c.parentId) (childrenOf[c.parentId] ??= []).push(c);
  }
  Object.values(childrenOf).forEach((arr) =>
    arr.sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt)),
  );

  return (
    <section className="mt-12">
      {/* 标题条 */}
      <div className="mb-5 flex items-center gap-3">
        <span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-fuji-400/25 via-sakura-300/20 to-matcha-300/15 text-primary ring-1 ring-primary/20 shadow-glow-fuji">
          <MessageCircle className="h-4 w-4" />
        </span>
        <div className="flex items-baseline gap-2">
          <h2 className="font-display text-xl font-semibold">
            评论
            <span className="ml-1.5 text-foreground/45">{items.length}</span>
          </h2>
          {me && (
            <span className="text-[11px] text-foreground/45">
              · 以 <span className="text-foreground/65">{me.displayName}</span> 身份发言
            </span>
          )}
        </div>
      </div>

      {/* 输入区 */}
      {!allowComment ? (
        <div className="rounded-2xl border border-dashed border-border/60 bg-card/40 p-6 text-center text-sm text-foreground/55">
          本文已关闭评论
        </div>
      ) : !me && needLogin ? (
        <div className="rounded-2xl border border-border/60 bg-card p-6 text-center text-sm text-foreground/65">
          请先{' '}
          <Link href="/login" className="text-primary hover:underline">
            登录
          </Link>{' '}
          或{' '}
          <Link href="/register" className="text-primary hover:underline">
            注册
          </Link>{' '}
          后参与讨论
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => submit(e)}
          className="rounded-2xl border border-border/60 bg-card/85 p-3 shadow-card-soft backdrop-blur-sm transition focus-within:border-primary/40 focus-within:shadow-glow-fuji sm:p-4"
        >
          <div className="flex items-start gap-3">
            {me && (
              <ExternalAvatar
                src={me.avatarUrl}
                alt={me.displayName}
                className="hidden h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-primary/15 sm:block"
                fallback={
                  <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-fuji-100 text-fuji-700 ring-2 ring-primary/15 dark:bg-sumi-700 dark:text-fuji-200 sm:grid">
                    <UserIcon className="h-4 w-4" />
                  </span>
                }
              />
            )}
            <div className="min-w-0 flex-1">
              <Textarea
                ref={topTextareaRef}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="说点什么吧… 支持表情 😊 / Ctrl+Enter 快速发送"
                rows={3}
                maxLength={2000}
                className="resize-none border-none bg-transparent text-sm focus-visible:ring-0"
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    if (content.trim() && !submitting) {
                      submit(e as unknown as FormEvent);
                    }
                  }
                }}
              />
              <div className="mt-1 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <EmojiPicker
                    side="top"
                    onPick={(em) => insertAtCursor(topTextareaRef, setContent, content, em)}
                  />
                  <span className="text-[11px] text-foreground/45">
                    {content.length}/2000
                  </span>
                </div>
                <Button
                  type="submit"
                  disabled={submitting || !content.trim()}
                  size="sm"
                  className="rounded-full"
                >
                  <Send className="mr-1 h-3.5 w-3.5" />
                  {submitting ? '提交中…' : '发表评论'}
                </Button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* 评论列表 */}
      <ul className="mt-6 space-y-3">
        {loading ? (
          <>
            <li className="h-28 rounded-2xl skel" />
            <li className="h-28 rounded-2xl skel" />
            <li className="h-28 rounded-2xl skel" />
          </>
        ) : roots.length === 0 ? (
          <li className="grid place-items-center gap-2 rounded-2xl border border-dashed border-border/60 bg-card/40 px-6 py-12 text-center text-sm text-foreground/55">
            <Sparkles className="h-5 w-5 text-foreground/35" />
            还没有评论，第一个发声吧～
          </li>
        ) : (
          roots.map((c) => (
            <li
              key={c.id}
              className={cn(
                'group rounded-2xl border bg-card/85 p-4 backdrop-blur-sm transition hover:shadow-card-soft sm:p-5',
                c.pinned
                  ? 'border-primary/45 bg-gradient-to-br from-primary/[0.06] via-card/80 to-card/85 shadow-glow-fuji'
                  : 'border-border/60',
              )}
            >
              <CommentRow
                c={c}
                me={me}
                meta={meta}
                editingId={editingId}
                editingContent={editingContent}
                editTextareaRef={editTextareaRef}
                savingId={savingId}
                onStartReply={(id) => {
                  setReplyTo(id);
                  setReplyContent('');
                  // 等渲染完聚焦
                  requestAnimationFrame(() => replyTextareaRef.current?.focus());
                }}
                onStartEdit={(c) => {
                  setEditingId(c.id);
                  setEditingContent(c.content);
                  requestAnimationFrame(() => editTextareaRef.current?.focus());
                }}
                onCancelEdit={() => {
                  setEditingId(null);
                  setEditingContent('');
                }}
                onSaveEdit={async () => {
                  if (!editingId) return;
                  const text = editingContent.trim();
                  if (!text) return;
                  await patch(editingId, { content: text }, '已保存');
                  setEditingId(null);
                  setEditingContent('');
                }}
                onEditingChange={setEditingContent}
                onEditEmojiPick={(em) =>
                  insertAtCursor(editTextareaRef, setEditingContent, editingContent, em)
                }
                onTogglePin={(c) => patch(c.id, { pinned: !c.pinned }, c.pinned ? '已取消置顶' : '已置顶')}
                onTogglePrivate={(c) =>
                  patch(c.id, { isPrivate: !c.isPrivate }, c.isPrivate ? '已转为公开' : '已转为私密')
                }
                onReject={reject}
                onDelete={remove}
              />

              {/* 子回复 */}
              {(childrenOf[c.id] ?? []).length > 0 && (
                <ul className="relative mt-4 space-y-3 pl-6 before:absolute before:bottom-2 before:left-2 before:top-2 before:w-0.5 before:rounded-full before:bg-gradient-to-b before:from-primary/40 before:via-primary/15 before:to-transparent">
                  {(childrenOf[c.id] ?? []).map((cc) => (
                    <li key={cc.id}>
                      <CommentRow
                        c={cc}
                        me={me}
                        meta={meta}
                        compact
                        editingId={editingId}
                        editingContent={editingContent}
                        editTextareaRef={editTextareaRef}
                        savingId={savingId}
                        onStartReply={(id) => {
                          setReplyTo(id);
                          setReplyContent('');
                          requestAnimationFrame(() => replyTextareaRef.current?.focus());
                        }}
                        onStartEdit={(c) => {
                          setEditingId(c.id);
                          setEditingContent(c.content);
                          requestAnimationFrame(() => editTextareaRef.current?.focus());
                        }}
                        onCancelEdit={() => {
                          setEditingId(null);
                          setEditingContent('');
                        }}
                        onSaveEdit={async () => {
                          if (!editingId) return;
                          const text = editingContent.trim();
                          if (!text) return;
                          await patch(editingId, { content: text }, '已保存');
                          setEditingId(null);
                          setEditingContent('');
                        }}
                        onEditingChange={setEditingContent}
                        onEditEmojiPick={(em) =>
                          insertAtCursor(editTextareaRef, setEditingContent, editingContent, em)
                        }
                        onTogglePin={(c) => patch(c.id, { pinned: !c.pinned }, c.pinned ? '已取消置顶' : '已置顶')}
                        onTogglePrivate={(c) =>
                          patch(c.id, { isPrivate: !c.isPrivate }, c.isPrivate ? '已转为公开' : '已转为私密')
                        }
                        onReject={reject}
                        onDelete={remove}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {/* 行内回复表单 */}
              {replyTo === c.id && me && (
                <form
                  noValidate
                  onSubmit={(e) => submit(e, { parentId: c.id })}
                  className="mt-3 rounded-xl border border-primary/20 bg-foreground/[0.03] p-3 shadow-glow-fuji"
                >
                  <Textarea
                    ref={replyTextareaRef}
                    value={replyContent}
                    onChange={(e) => setReplyContent(e.target.value)}
                    placeholder={`回复 @${c.author?.displayName ?? '匿名用户'}…`}
                    rows={2}
                    maxLength={2000}
                    autoFocus
                    className="resize-none border-none bg-transparent text-sm focus-visible:ring-0"
                    onKeyDown={(e) => {
                      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                        e.preventDefault();
                        if (replyContent.trim() && !submitting) {
                          submit(e as unknown as FormEvent, { parentId: c.id });
                        }
                      } else if (e.key === 'Escape') {
                        setReplyTo(null);
                        setReplyContent('');
                      }
                    }}
                  />
                  <div className="mt-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-1">
                      <EmojiPicker
                        side="top"
                        onPick={(em) =>
                          insertAtCursor(replyTextareaRef, setReplyContent, replyContent, em)
                        }
                      />
                      <span className="text-[11px] text-foreground/40">
                        {replyContent.length}/2000
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyTo(null);
                          setReplyContent('');
                        }}
                        className="text-xs text-foreground/55 hover:text-foreground"
                      >
                        取消
                      </button>
                      <Button
                        type="submit"
                        size="sm"
                        disabled={submitting || !replyContent.trim()}
                        className="rounded-full"
                      >
                        <Send className="mr-1 h-3.5 w-3.5" />
                        发送
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </li>
          ))
        )}
      </ul>
    </section>
  );
}

function formatDate(s: string): string {
  const d = new Date(s);
  const diff = Date.now() - d.getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return '刚刚';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} 分钟前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} 小时前`;
  const day = Math.floor(hr / 24);
  if (day < 30) return `${day} 天前`;
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

/** 外链头像：加载失败时降级到首字母兜底。 */
function ExternalAvatar({
  src,
  alt,
  fallback,
  className,
}: {
  src: string | null;
  alt: string;
  fallback: ReactNode;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);
  if (!src || errored) return <>{fallback}</>;
  return (
    <MediaImage
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      className={className}
      onError={() => setErrored(true)}
    />
  );
}

// ─────────────────────────────────────────────
// 单条评论行（含头像 / 角标 / 内容 / 操作菜单）
// ─────────────────────────────────────────────
function CommentRow({
  c,
  me,
  meta,
  compact = false,
  editingId,
  editingContent,
  editTextareaRef,
  savingId,
  onStartReply,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onEditingChange,
  onEditEmojiPick,
  onTogglePin,
  onTogglePrivate,
  onReject,
  onDelete,
}: {
  c: CommentItem;
  me: MeShape | null;
  meta: ListMeta | null;
  compact?: boolean;
  editingId: string | null;
  editingContent: string;
  editTextareaRef: React.RefObject<HTMLTextAreaElement | null>;
  savingId: string | null;
  onStartReply: (id: string) => void;
  onStartEdit: (c: CommentItem) => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  onEditingChange: (v: string) => void;
  onEditEmojiPick: (emoji: string) => void;
  onTogglePin: (c: CommentItem) => void;
  onTogglePrivate: (c: CommentItem) => void;
  onReject: (c: CommentItem) => void;
  onDelete: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const isAuthor = !!c.author && me?.id === c.author.id;
  const isPostAuthor = meta?.viewer?.isPostAuthor ?? false;
  const isAdmin = meta?.viewer?.isAdmin ?? false;
  const canPin = isPostAuthor || isAdmin;
  const canPrivate = isAuthor || isPostAuthor || isAdmin;
  const canEdit = isAuthor;
  const canReject = isPostAuthor || isAdmin;
  const canDelete = isAuthor || isPostAuthor || isAdmin;
  const showMenu = canPin || canPrivate || canEdit || canReject || canDelete;
  const editing = editingId === c.id;
  const saving = savingId === c.id;

  return (
    <div className="flex gap-3">
      <div
        className={cn(
          'shrink-0 overflow-hidden rounded-full ring-2 transition',
          c.isPostAuthor ? 'ring-primary/40' : 'ring-border/60 group-hover:ring-primary/25',
          compact ? 'h-7 w-7' : 'h-10 w-10',
        )}
      >
        <ExternalAvatar
          src={c.author?.avatarUrl ?? null}
          alt={c.author?.displayName ?? '匿名'}
          className="h-full w-full object-cover"
          fallback={
            <span className="grid h-full w-full place-items-center bg-fuji-100 text-fuji-700 dark:bg-sumi-700 dark:text-fuji-200">
              <UserIcon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
            </span>
          }
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {c.author ? (
            <Link
              href={`/author/${c.author.username}`}
              className="text-sm font-medium text-foreground hover:text-primary"
            >
              {c.author.displayName}
            </Link>
          ) : (
            <span className="text-sm font-medium text-foreground/55">匿名用户</span>
          )}

          {/* 文章作者角标 */}
          {c.isPostAuthor && (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-1.5 py-0.5 text-[10px] font-medium text-primary">
              <Crown className="h-2.5 w-2.5" />
              作者
            </span>
          )}
          {/* 管理员角标 */}
          {(c.author?.role === 'ADMIN' || c.author?.role === 'SUPER_ADMIN') && !c.isPostAuthor && (
            <span className="inline-flex items-center gap-1 rounded-full bg-fuji-500/15 px-1.5 py-0.5 text-[10px] font-medium text-fuji-700 dark:text-fuji-200">
              <Shield className="h-2.5 w-2.5" />
              管理
            </span>
          )}
          {/* 置顶角标 */}
          {c.pinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
              <Pin className="h-2.5 w-2.5" />
              置顶
            </span>
          )}
          {/* 私密角标（仅可见者看到） */}
          {c.isPrivate && (
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground/8 px-1.5 py-0.5 text-[10px] font-medium text-foreground/65">
              <EyeOff className="h-2.5 w-2.5" />
              私密
            </span>
          )}
          <span className="text-[11px] text-foreground/45" title={new Date(c.createdAt).toLocaleString('zh-CN')}>
            {formatDate(c.createdAt)}
            {c.editedAt && <span className="ml-1 text-foreground/35">· 已编辑</span>}
          </span>
        </div>

        {editing ? (
          <div className="mt-2 rounded-xl border border-primary/25 bg-foreground/[0.03] p-2.5 shadow-glow-fuji">
            <Textarea
              ref={editTextareaRef}
              value={editingContent}
              onChange={(e) => onEditingChange(e.target.value)}
              rows={3}
              maxLength={2000}
              autoFocus
              className="resize-none border-none bg-transparent text-sm focus-visible:ring-0"
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  if (editingContent.trim() && !saving) onSaveEdit();
                } else if (e.key === 'Escape') {
                  onCancelEdit();
                }
              }}
            />
            <div className="mt-1.5 flex items-center justify-between">
              <EmojiPicker side="top" onPick={onEditEmojiPick} />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onCancelEdit}
                  disabled={saving}
                  className="text-xs text-foreground/55 hover:text-foreground"
                >
                  取消
                </button>
                <Button
                  type="button"
                  size="sm"
                  onClick={onSaveEdit}
                  disabled={saving || !editingContent.trim()}
                  className="rounded-full"
                >
                  {saving ? '保存中…' : '保存'}
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-foreground/85 sm:text-sm">
            {c.content}
          </p>
        )}

        {/* 操作行 */}
        {!editing && (
          <div className="mt-2 flex items-center gap-2 text-[11px]">
            {me && (
              <button
                type="button"
                onClick={() => onStartReply(c.id)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-foreground/55 transition hover:bg-primary/10 hover:text-primary"
              >
                <CornerDownRight className="h-3 w-3" />
                回复
              </button>
            )}
            {showMenu && (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  className="grid h-6 w-6 place-items-center rounded-full text-foreground/45 transition hover:bg-foreground/5 hover:text-foreground"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </button>
                {menuOpen && (
                  <div
                    role="menu"
                    className="absolute left-0 top-[calc(100%+4px)] z-20 w-32 overflow-hidden rounded-xl border border-border/60 bg-background/98 py-1 shadow-card-float backdrop-blur-xl"
                  >
                    {canPin && (
                      <MenuItem
                        icon={c.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
                        label={c.pinned ? '取消置顶' : '置顶'}
                        onClick={() => {
                          setMenuOpen(false);
                          onTogglePin(c);
                        }}
                      />
                    )}
                    {canPrivate && (
                      <MenuItem
                        icon={c.isPrivate ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        label={c.isPrivate ? '转为公开' : '设为私密'}
                        onClick={() => {
                          setMenuOpen(false);
                          onTogglePrivate(c);
                        }}
                      />
                    )}
                    {canEdit && (
                      <MenuItem
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        label="编辑"
                        onClick={() => {
                          setMenuOpen(false);
                          onStartEdit(c);
                        }}
                      />
                    )}
                    {canReject && (
                      <MenuItem
                        icon={<X className="h-3.5 w-3.5" />}
                        label="驳回"
                        onClick={() => {
                          setMenuOpen(false);
                          onReject(c);
                        }}
                      />
                    )}
                    {canDelete && (
                      <MenuItem
                        icon={<Trash2 className="h-3.5 w-3.5" />}
                        label="删除"
                        danger
                        onClick={() => {
                          setMenuOpen(false);
                          onDelete(c.id);
                        }}
                      />
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function MenuItem({
  icon,
  label,
  danger,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 px-3 py-1.5 text-xs transition-colors',
        danger
          ? 'text-destructive hover:bg-destructive/8'
          : 'text-foreground/80 hover:bg-foreground/5 hover:text-foreground',
      )}
    >
      {icon}
      {label}
    </button>
  );
}
