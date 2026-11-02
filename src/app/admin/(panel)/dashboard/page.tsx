import Link from 'next/link';
import {
  ArrowUpRight,
  FileText,
  Gamepad2,
  HardDrive,
  ImageIcon,
  MessageSquare,
  PencilLine,
  Upload,
  Users,
} from 'lucide-react';
import { getCurrentUser } from '@/lib/auth/session';
import { getDashboardData } from '@/lib/dashboard-repository';

export const dynamic = 'force-dynamic';
export const metadata = { title: '仪表盘' };

export default async function DashboardPage() {
  const [me, dashboard] = await Promise.all([getCurrentUser(), getDashboardData()]);
  const {
    gameCount,
    photoCount,
    articleCount,
    pageCount,
    draftCount,
    pendingComments,
    userCount,
    commentCount,
    mediaCount,
    mediaTotalBytes,
  } = dashboard.counts;
  const published = gameCount + photoCount + articleCount + pageCount;

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs text-primary">
            {dashboard.siteConfig?.siteName ?? 'Galgame VIP'} 后台
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold">
            欢迎回来，{me?.displayName ?? '管理员'}
          </h1>
          <p className="mt-1 text-xs text-foreground/55">
            已发布 {published} 篇内容，当前有 {draftCount} 篇草稿待处理。
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/posts/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-medium text-primary-foreground"
          >
            <PencilLine className="h-3.5 w-3.5" />
            新建文章
          </Link>
          <Link
            href="/admin/media"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border/60 px-3 py-2 text-xs font-medium hover:bg-muted"
          >
            <Upload className="h-3.5 w-3.5" />
            上传媒体
          </Link>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="内容"
          value={published}
          href="/admin/posts"
          Icon={FileText}
          detail={`${articleCount} 文章 · ${gameCount} 游戏 · ${photoCount} 图片 · ${pageCount} 页面`}
        />
        <Metric
          label="媒体库"
          value={mediaCount}
          href="/admin/media"
          Icon={HardDrive}
          detail={formatBytes(mediaTotalBytes)}
        />
        <Metric
          label="用户"
          value={userCount}
          href="/admin/users"
          Icon={Users}
          detail="统一账号体系"
        />
        <Metric
          label="评论"
          value={commentCount}
          href="/admin/comments"
          Icon={MessageSquare}
          detail={pendingComments ? `${pendingComments} 条待审` : '全部已处理'}
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Panel title="最近发布" href="/admin/posts" linkLabel="查看文章">
          {dashboard.recentPosts.length === 0 ? (
            <Empty>暂无文章，开始创建第一篇内容。</Empty>
          ) : (
            <ul className="divide-y divide-border/40">
              {dashboard.recentPosts.map((post: { id: string; title: string; type: string; status: string }) => (
                <li key={post.id}>
                  <Link
                    href={`/admin/posts/${post.id}/edit`}
                    className="flex items-center gap-3 py-3 hover:text-primary"
                  >
                    {post.type === 'ARTICLE' ? (
                      <FileText className="h-4 w-4 text-primary" />
                    ) : post.type === 'GAME' ? (
                      <Gamepad2 className="h-4 w-4 text-primary" />
                    ) : (
                      <ImageIcon className="h-4 w-4 text-primary" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm">
                      {post.title || '未命名草稿'}
                    </span>
                    <span className="text-[11px] text-foreground/45">
                      {post.status === 'PUBLISHED' ? '已发布' : '草稿'}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-foreground/35" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="站点接入" href="/admin/steam" linkLabel="管理 Steam">
          <div className="space-y-3 text-sm">
            <Status
              label="Steam 数据同步"
              value={dashboard.steamConfigured ? '已配置 API Key' : '尚未配置 API Key'}
              active={dashboard.steamConfigured}
            />
            <Status
              label="Steam 登录"
              value={dashboard.siteConfig?.steamLoginEnabled ? '已启用' : '未启用'}
              active={Boolean(dashboard.siteConfig?.steamLoginEnabled)}
            />
            <Status label="R2 媒体库" value="已由 Workers 绑定" active />
          </div>
        </Panel>
      </section>
    </div>
  );
}

function Metric({
  label,
  value,
  href,
  Icon,
  detail,
}: {
  label: string;
  value: number;
  href: string;
  Icon: typeof FileText;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border border-border/60 bg-card p-4 shadow-card-soft transition hover:border-primary/35"
    >
      <div className="flex items-center justify-between text-xs text-foreground/55">
        <span>{label}</span>
        <Icon className="h-4 w-4 text-primary" />
      </div>
      <div className="mt-2 text-2xl font-semibold tabular-nums">
        {value.toLocaleString('zh-CN')}
      </div>
      <p className="mt-1 truncate text-[11px] text-foreground/50">{detail}</p>
    </Link>
  );
}

function Panel({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border/60 bg-card p-5 shadow-card-soft">
      <header className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-base font-semibold">{title}</h2>
        <Link href={href} className="text-xs text-primary hover:underline">
          {linkLabel}
        </Link>
      </header>
      {children}
    </section>
  );
}

function Status({ label, value, active }: { label: string; value: string; active: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border/40 px-3 py-2">
      <span>{label}</span>
      <span className={active ? 'text-xs text-emerald-600' : 'text-xs text-foreground/50'}>
        {value}
      </span>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-foreground/50">{children}</p>;
}

function formatBytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 ** 2).toFixed(1)} MB`;
}
