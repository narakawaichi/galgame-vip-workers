import * as Icons from 'lucide-react';
import { sanitizePostHtml } from '@/lib/sanitize';
import type { AnnouncementConfig, AnnouncementVariant } from '@/lib/layout/types';
import { AnnouncementDismissibleWrapper } from './announcement-dismissible';

/**
 * 公告块（紧凑单行便笺风格）
 *
 * 视觉：
 *   - 一根通栏的细长便笺条，圆角 + 轻微旋转 + 阴影
 *   - 左侧短胶带（带 -rotate-3，模拟手贴纸感）
 *   - 紧接着是图标 + 标题 + 正文（同一行，过长省略号）
 *   - 5 种 variant 对应不同纸色
 *   - dismissible 时右侧出现 X 按钮
 *
 * 注意：
 *   - body 优先级 < title；只有 title 也能成立
 *   - 整体 max-h 一行；正文很长会单行省略
 *   - 想显示多行/富文本？请用 CUSTOM_HTML 块
 */
export function BlockAnnouncement({ config }: { config: AnnouncementConfig }) {
  const html = sanitizePostHtml(config.body ?? '');
  if (!config.title.trim() && !html.trim()) return null;

  const inner = (
    <AnnouncementInner
      variant={config.variant}
      title={config.title}
      html={html}
      icon={config.icon}
      dismissible={config.dismissible}
    />
  );

  if (config.dismissible) {
    const storageKey = `notice:${config.variant}:${config.title}`.slice(0, 80);
    return <AnnouncementDismissibleWrapper storageKey={storageKey}>{inner}</AnnouncementDismissibleWrapper>;
  }
  return inner;
}

interface VariantStyle {
  paper: string;
  tape: string;
  defaultIcon: keyof typeof Icons;
  text: string;
  rotate: string;
}

const VARIANT_STYLE: Record<AnnouncementVariant, VariantStyle> = {
  info: {
    paper: '#e6f1ff',
    tape: 'rgba(59, 130, 246, 0.32)',
    defaultIcon: 'Info',
    text: '#0c4a6e',
    rotate: '-0.25deg',
  },
  success: {
    paper: '#dcfce7',
    tape: 'rgba(16, 185, 129, 0.32)',
    defaultIcon: 'CheckCircle2',
    text: '#065f46',
    rotate: '0.25deg',
  },
  warning: {
    paper: '#fef3c7',
    tape: 'rgba(245, 158, 11, 0.32)',
    defaultIcon: 'AlertTriangle',
    text: '#854d0e',
    rotate: '-0.3deg',
  },
  error: {
    paper: '#fee2e2',
    tape: 'rgba(244, 63, 94, 0.32)',
    defaultIcon: 'AlertOctagon',
    text: '#9f1239',
    rotate: '0.2deg',
  },
  tip: {
    paper: '#ede9fe',
    tape: 'rgba(139, 92, 246, 0.32)',
    defaultIcon: 'Lightbulb',
    text: '#4c1d95',
    rotate: '-0.2deg',
  },
};

function AnnouncementInner({
  variant,
  title,
  html,
  icon,
  dismissible,
}: {
  variant: AnnouncementVariant;
  title: string;
  html: string;
  icon: string | null;
  dismissible: boolean;
}) {
  const v = VARIANT_STYLE[variant];
  const Icon = resolveLucide(icon || v.defaultIcon);
  return (
    <div
      className="group relative isolate"
      style={{ transform: `rotate(${v.rotate})` }}
      data-announcement-card={dismissible ? 'true' : undefined}
    >
      <div
        className="relative flex items-center gap-3 overflow-hidden rounded-md py-2.5 pl-12 pr-4 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.18),0_1px_3px_-1px_rgba(15,23,42,0.10)] transition duration-300 group-hover:-translate-y-0.5 group-hover:shadow-[0_8px_18px_-4px_rgba(15,23,42,0.22),0_2px_5px_-1px_rgba(15,23,42,0.12)] sm:py-3 sm:pl-14"
        style={{ background: v.paper, color: v.text }}
      >
        {/* 左侧短胶带（替代之前顶部的胶带），位置稍微突出 + 倾斜 */}
        <span
          aria-hidden
          className="absolute left-2 top-1/2 h-5 w-7 -translate-y-1/2 -rotate-12 shadow-[0_1px_2px_-1px_rgba(0,0,0,0.18)]"
          style={{ background: v.tape }}
        />

        {/* 图标 */}
        {Icon && (
          <span
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/55 ring-1 ring-black/5"
            style={{ color: v.text }}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>
        )}

        {/* 标题 + 正文（一行，inline，过长 truncate） */}
        <div className="min-w-0 flex-1 text-sm leading-tight">
          {title && (
            <span className="font-display font-semibold" style={{ color: v.text }}>
              {title}
            </span>
          )}
          {title && html && <span className="px-1.5 opacity-50">·</span>}
          {html && (
            <span
              className="opacity-90 [&_*]:!inline [&_p]:!inline [&_a]:font-medium [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-semibold"
              style={{ color: v.text }}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          )}
        </div>

        {/* 关闭按钮 */}
        {dismissible && (
          <button
            type="button"
            data-announcement-close
            aria-label="关闭公告"
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-black/5 transition hover:bg-black/12"
            style={{ color: v.text }}
          >
            <Icons.X className="h-3 w-3" />
          </button>
        )}
      </div>
    </div>
  );
}

function resolveLucide(name: string): React.ComponentType<{ className?: string }> | null {
  const map = Icons as unknown as Record<string, React.ComponentType<{ className?: string }>>;
  return map[name] ?? null;
}
