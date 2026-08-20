import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { BlockStyle } from '@/lib/layout/types';

const CONTAINER_CLASS: Record<BlockStyle['containerWidth'], string> = {
  narrow: 'mx-auto max-w-3xl px-4',
  normal: 'container',
  wide: 'mx-auto max-w-7xl px-4 sm:px-6',
  full: 'w-full px-0',
};

const ALIGN_CLASS: Record<BlockStyle['textAlign'], string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

const SHADOW_CLASS: Record<BlockStyle['shadow'], string> = {
  none: '',
  soft: 'shadow-card-soft',
  float: 'shadow-card-float',
};

const GRADIENT_DIR: Record<BlockStyle['bgGradientDir'], string> = {
  'to-r': 'to right',
  'to-br': 'to bottom right',
  'to-b': 'to bottom',
  'to-bl': 'to bottom left',
};

/**
 * 把 BlockStyle 翻译成 inline style + className
 *
 * - 背景：none / solid / gradient / image（带蒙层）
 * - 阴影：通过 className 走 Tailwind preset
 * - 圆角：style.borderRadius -> inline borderRadius
 * - paddingY / marginY -> inline padding / margin
 * - textColor -> inline color
 */
function styleToCss(s: BlockStyle): { style: CSSProperties; className: string } {
  const style: CSSProperties = {
    paddingTop: s.paddingY,
    paddingBottom: s.paddingY,
    marginTop: s.marginY,
    marginBottom: s.marginY,
    borderRadius: s.borderRadius || undefined,
  };

  if (s.bgKind === 'solid' && s.bgColor) {
    style.backgroundColor = s.bgColor;
  } else if (s.bgKind === 'gradient' && s.bgColor && s.bgGradientTo) {
    style.backgroundImage = `linear-gradient(${GRADIENT_DIR[s.bgGradientDir]}, ${s.bgColor}, ${s.bgGradientTo})`;
  } else if (s.bgKind === 'image' && s.bgImageUrl) {
    style.backgroundImage = `url(${s.bgImageUrl})`;
    style.backgroundSize = 'cover';
    style.backgroundPosition = 'center';
  }

  if (s.textColor) style.color = s.textColor;

  // 圆角时，让圆角包进背景
  if (s.borderRadius) style.overflow = 'hidden';

  return {
    style,
    className: cn(SHADOW_CLASS[s.shadow]),
  };
}

interface BlockShellProps {
  style: BlockStyle;
  /** 块外层 wrapper 的额外 className（可选） */
  className?: string;
  children: ReactNode;
  /** 当 bgKind=image 时叠加蒙层（覆盖默认 35%） */
  withImageOverlay?: boolean;
}

/**
 * 块外层「壳」：负责把 BlockStyle 翻译成视觉效果。
 * 不强制添加 container，由内部块自己决定使用 CONTAINER_CLASS 或全宽。
 */
export function BlockShell({ style, className, children, withImageOverlay = true }: BlockShellProps) {
  const { style: css, className: cls } = styleToCss(style);
  const useOverlay = withImageOverlay && style.bgKind === 'image' && style.bgImageOverlay > 0;

  return (
    <section
      className={cn('relative isolate', cls, ALIGN_CLASS[style.textAlign], className)}
      style={css}
    >
      {useOverlay && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10"
          style={{ backgroundColor: `rgba(0,0,0,${style.bgImageOverlay / 100})` }}
        />
      )}
      <div className={cn(CONTAINER_CLASS[style.containerWidth])}>{children}</div>
    </section>
  );
}
