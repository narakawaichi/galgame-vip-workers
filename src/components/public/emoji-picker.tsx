'use client';

import { useEffect, useRef, useState } from 'react';
import { Smile } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Emoji 选择器（无外部依赖、纯 unicode）
 *
 *  - 一组按类别分页的 emoji 面板，常用 8 类
 *  - 点击触发按钮（微笑脸图标）打开面板
 *  - 选中后调用 `onPick(emoji)` 由父组件决定如何插入（一般是 textarea cursor 处）
 *  - 点击面板外部 / 按 Esc → 自动关闭
 *
 * 单文件 ~250 行；emoji 列表约 200 个，覆盖常见聊天场景
 */

interface Category {
  key: string;
  label: string;
  emojis: string[];
}

const CATEGORIES: Category[] = [
  {
    key: 'smileys',
    label: '😀',
    emojis: [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
      '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩',
      '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪',
      '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨',
      '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥',
      '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕',
      '🤢', '🤮', '🤧', '🥵', '🥶', '😵', '🤯', '🤠',
      '🥳', '😎', '🤓', '🧐',
    ],
  },
  {
    key: 'emotions',
    label: '😢',
    emojis: [
      '☹️', '🙁', '😕', '😟', '😮', '😯', '😲', '😳',
      '😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱',
      '😖', '😣', '😞', '😓', '😩', '😫', '😤', '😡',
      '😠', '🤬', '👿', '💀', '☠️', '💩',
    ],
  },
  {
    key: 'gestures',
    label: '👍',
    emojis: [
      '👍', '👎', '👌', '🤌', '🤏', '✌️', '🤞', '🫰',
      '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇',
      '☝️', '👋', '🤚', '🖐️', '✋', '🖖', '🫱', '🫲',
      '👏', '🙌', '🫶', '🤲', '🤝', '🙏', '✍️', '💪',
    ],
  },
  {
    key: 'hearts',
    label: '❤️',
    emojis: [
      '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
      '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖',
      '💘', '💝', '💟', '♥️', '💌', '💋', '👄', '💯',
    ],
  },
  {
    key: 'animals',
    label: '🐱',
    emojis: [
      '🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼',
      '🐨', '🐯', '🦁', '🐮', '🐷', '🐽', '🐸', '🐵',
      '🐔', '🐧', '🐦', '🐤', '🦆', '🦉', '🐺', '🐗',
      '🐴', '🦄', '🐝', '🪱', '🐛', '🦋', '🐌', '🐞',
    ],
  },
  {
    key: 'food',
    label: '🍰',
    emojis: [
      '🍎', '🍊', '🍋', '🍌', '🍉', '🍇', '🍓', '🫐',
      '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🌽', '🥕',
      '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🌯', '🥙',
      '🍣', '🍱', '🍙', '🍚', '🍛', '🍜', '🍝', '🍤',
      '🍰', '🎂', '🍪', '🍩', '🍦', '🍨', '🍫', '🍬',
      '🍭', '🍮', '🍯', '🍵', '☕', '🍺', '🍷', '🥂',
    ],
  },
  {
    key: 'activities',
    label: '⚽',
    emojis: [
      '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏉', '🎱',
      '🎳', '🏓', '🏸', '🏒', '🏑', '🥍', '🥊', '🥋',
      '⛳', '🎯', '🪁', '🎮', '🎲', '🧩', '🎼', '🎤',
      '🎧', '🎷', '🎸', '🎹', '🎺', '🎻', '🥁', '🎬',
    ],
  },
  {
    key: 'symbols',
    label: '✨',
    emojis: [
      '✨', '⭐', '🌟', '💫', '🔥', '💥', '☀️', '🌈',
      '☁️', '⛅', '🌤️', '🌧️', '⚡', '❄️', '⛄', '🌸',
      '🌺', '🌻', '🌷', '🌹', '🍀', '🌿', '🌳', '🌴',
      '🎉', '🎊', '🎁', '🎈', '🎂', '🏆', '🥇', '🥈',
      '🥉', '🎖️', '🏅', '👑', '💎', '💰', '💸', '🔔',
    ],
  },
];

export function EmojiPicker({
  onPick,
  side = 'top',
}: {
  onPick: (emoji: string) => void;
  /** 面板相对于触发按钮的位置 */
  side?: 'top' | 'bottom';
}) {
  const [open, setOpen] = useState(false);
  const [activeCat, setActiveCat] = useState(CATEGORIES[0].key);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDoc);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDoc);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const cat = CATEGORIES.find((c) => c.key === activeCat) ?? CATEGORIES[0];

  return (
    <div ref={rootRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="插入表情"
        title="插入表情"
        className={cn(
          'inline-flex h-7 w-7 items-center justify-center rounded-full text-foreground/55 transition hover:bg-primary/10 hover:text-primary',
          open && 'bg-primary/10 text-primary',
        )}
      >
        <Smile className="h-4 w-4" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="emoji 选择器"
          className={cn(
            'absolute left-0 z-30 w-72 overflow-hidden rounded-2xl border border-border/60 bg-background/98 shadow-card-float backdrop-blur-xl',
            side === 'top' ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]',
          )}
        >
          {/* 类别 tabs */}
          <div className="flex items-center justify-between gap-1 border-b border-border/40 px-1.5 py-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setActiveCat(c.key)}
                aria-label={c.key}
                title={c.key}
                className={cn(
                  'grid h-7 w-7 place-items-center rounded-lg text-base transition',
                  activeCat === c.key
                    ? 'bg-primary/12 ring-1 ring-primary/35'
                    : 'hover:bg-foreground/5',
                )}
              >
                {c.label}
              </button>
            ))}
          </div>

          {/* emoji 网格 */}
          <div className="max-h-56 overflow-y-auto p-1.5">
            <div className="grid grid-cols-8 gap-0.5">
              {cat.emojis.map((e, i) => (
                <button
                  key={`${cat.key}-${i}`}
                  type="button"
                  onClick={() => {
                    onPick(e);
                    // 选完不立即关闭，方便连续点选；按 Esc 或点外部关闭
                  }}
                  className="grid h-8 w-8 place-items-center rounded-md text-lg transition hover:bg-primary/10"
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          {/* 底栏：关闭按钮 */}
          <div className="flex items-center justify-between border-t border-border/40 px-2.5 py-1 text-[10px] text-foreground/50">
            <span>{cat.emojis.length} 个</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full bg-foreground/5 px-2 py-0.5 hover:bg-foreground/10"
            >
              收起
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
