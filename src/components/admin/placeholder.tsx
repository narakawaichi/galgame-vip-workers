import { Construction } from 'lucide-react';

export function PagePlaceholder({
  title,
  desc,
  milestone,
}: {
  title: string;
  desc: string;
  milestone: string;
}) {
  return (
    <div className="grid min-h-[60vh] place-items-center">
      <div className="washi max-w-md rounded-3xl p-8 text-center shadow-card-soft">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-card-soft">
          <Construction className="h-6 w-6" />
        </div>
        <h2 className="text-xl font-bold">{title}</h2>
        <p className="mt-2 text-sm text-foreground/60">{desc}</p>
        <div className="mt-4 inline-block rounded-full bg-white/60 px-3 py-1 text-xs text-foreground/70 dark:bg-white/10">
          将于 {milestone} 上线
        </div>
      </div>
    </div>
  );
}
