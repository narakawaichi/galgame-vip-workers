import { cn } from '@/lib/utils';
import { postStatusZh, userStatusZh } from '@/lib/status-zh';

const STATUS_CLASS: Record<string, string> = {
  PUBLISHED: 'bg-matcha-500/15 text-matcha-700 dark:text-matcha-200',
  SCHEDULED: 'bg-sky-500/15 text-sky-700 dark:text-sky-200',
  DRAFT: 'bg-amber-500/15 text-amber-700 dark:text-amber-200',
  PRIVATE: 'bg-foreground/10 text-foreground/70',
  TRASH: 'bg-destructive/15 text-destructive',
  ACTIVE: 'bg-matcha-500/15 text-matcha-700 dark:text-matcha-200',
  BANNED: 'bg-destructive/15 text-destructive',
  PENDING: 'bg-amber-500/15 text-amber-700 dark:text-amber-200',
};

export function AdminStatusBadge({ status }: { status: string }) {
  const mapped = ['ACTIVE', 'BANNED'].includes(status)
    ? userStatusZh(status)
    : postStatusZh(status);

  return (
    <span
      className={cn(
        'inline-block rounded-full px-2 py-0.5 text-xs',
        STATUS_CLASS[status] ?? mapped.className ?? 'bg-foreground/10 text-foreground/70',
      )}
    >
      {mapped.label}
    </span>
  );
}

export function AdminEmptyRow({
  colSpan,
  children,
}: {
  colSpan: number;
  children: React.ReactNode;
}) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center text-xs text-foreground/55">
        {children}
      </td>
    </tr>
  );
}

export function AdminMobileCardList({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn('grid gap-3 md:hidden', className)}>{children}</div>;
}

export function AdminMobileCard({
  children,
  selected,
  className,
}: {
  children: React.ReactNode;
  selected?: boolean;
  className?: string;
}) {
  return (
    <article
      className={cn(
        'rounded-2xl border bg-card p-3 shadow-card-soft',
        selected ? 'border-primary ring-2 ring-primary/30' : 'border-border/60',
        className,
      )}
    >
      {children}
    </article>
  );
}

export function AdminMobileField({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] uppercase tracking-wide text-foreground/40">{label}</div>
      <div className="mt-0.5 text-xs text-foreground/70">{children}</div>
    </div>
  );
}
