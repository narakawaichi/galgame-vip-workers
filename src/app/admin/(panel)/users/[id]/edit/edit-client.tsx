'use client';

/**
 * 后台 · 编辑用户详情（client）
 *
 *  4 个 card 分组：
 *    1) 基础信息（displayName / email / role / status）
 *    2) 个人资料（avatarUrl URL + 预览、bannerUrl URL + 预览、bio）
 *    3) 隐私（allowNsfw）
 *    4) 安全（重置密码、mustChangePwd）
 *
 *  头像/背景 URL 字段：admin 可直接粘贴外链 URL 或清空（保存 → null）。
 *  不在后台提供"上传文件"入口（避免和用户中心的 Modal 上传逻辑重复），
 *  如果 admin 自己要上传，可去 /user/profile 或先用「媒体库」上传得到 URL。
 */

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Save,
  ShieldCheck,
  KeyRound,
  Trash2,
  ArrowLeft,
  UserCircle2,
  ImageIcon,
  EyeOff,
  ShieldAlert,
  Calendar,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiPatch, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';

type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
type Status = 'ACTIVE' | 'BANNED' | 'PENDING';

interface User {
  id: string;
  numericId: number;
  username: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  bio: string | null;
  role: Role;
  status: Status;
  allowNsfw: boolean;
  mustChangePwd: boolean;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  createdAt: string;
  counts: { posts: number; comments: number };
}

interface Props {
  user: User;
  isSelf: boolean;
  isSuperAdmin: boolean;
}

const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: '超级管理员',
  ADMIN: '管理员',
  USER: '普通用户',
};

export function UserEditClient({ user, isSelf, isSuperAdmin }: Props) {
  const router = useRouter();
  const confirm = useConfirm();

  // 编辑表单状态
  const [displayName, setDisplayName] = useState(user.displayName);
  const [email, setEmail] = useState(user.email);
  const [role, setRole] = useState<Role>(user.role);
  const [status, setStatus] = useState<Status>(user.status);
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl ?? '');
  const [bannerUrl, setBannerUrl] = useState(user.bannerUrl ?? '');
  const [bio, setBio] = useState(user.bio ?? '');
  const [allowNsfw, setAllowNsfw] = useState(user.allowNsfw);
  const [saving, setSaving] = useState(false);

  // 重置密码
  const [newPwd, setNewPwd] = useState('');
  const [mustChange, setMustChange] = useState(true);
  const [resetting, setResetting] = useState(false);

  // 仅 admin 编辑非自己的 SUPER_ADMIN 时禁止改任何字段；admin 编辑自己只能改部分
  const cannotEditRole = !isSuperAdmin || isSelf;
  // 普通 admin 不能编辑 SUPER_ADMIN
  const cannotEditAtAll = user.role === 'SUPER_ADMIN' && !isSuperAdmin;

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        displayName: displayName.trim(),
        email: email.trim(),
        status,
        avatarUrl: avatarUrl.trim() ? avatarUrl.trim() : null,
        bannerUrl: bannerUrl.trim() ? bannerUrl.trim() : null,
        bio: bio.trim() ? bio.trim() : null,
        allowNsfw,
      };
      if (!cannotEditRole && role !== user.role) body.role = role;
      await apiPatch(`/api/admin/users/${user.id}`, body);
      toast.success('已保存');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  async function resetPwd() {
    if (newPwd.length < 6) {
      toast.error('密码至少 6 位');
      return;
    }
    const ok = await confirm({
      title: `重置 ${user.username} 的密码？`,
      description: mustChange
        ? '保存后该用户首次登录时会被强制再次修改密码。'
        : '将直接使用你设置的密码，不强制再次修改。',
      tone: 'warning',
      confirmText: '重置',
    });
    if (!ok) return;
    setResetting(true);
    try {
      await apiPatch(`/api/admin/users/${user.id}`, {
        password: newPwd,
        mustChangePwd: mustChange,
      });
      toast.success('已重置密码');
      setNewPwd('');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '重置失败');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 头部 */}
      <header className="flex items-start justify-between gap-3">
        <div>
          <Link
            href="/admin/users"
            className="mb-2 inline-flex items-center gap-1 text-xs text-foreground/55 hover:text-primary"
          >
            <ArrowLeft className="h-3 w-3" />
            返回用户列表
          </Link>
          <h1 className="font-display text-2xl font-bold">
            编辑用户 <span className="tabular-nums text-foreground/50">#{user.numericId}</span>
          </h1>
          <p className="mt-1 text-xs text-foreground/55">
            @{user.username} · 注册于 {new Date(user.createdAt).toLocaleString('zh-CN')}
            {user.lastLoginAt && (
              <> · 最近登录 {new Date(user.lastLoginAt).toLocaleString('zh-CN')}</>
            )}
          </p>
        </div>
        <Link
          href={`/author/${user.username}`}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 rounded-lg border border-border/60 px-2.5 py-1.5 text-xs text-foreground/65 hover:border-primary/50 hover:text-primary"
        >
          <ExternalLink className="h-3 w-3" />
          公开主页
        </Link>
      </header>

      {/* 统计 */}
      <section className="grid grid-cols-2 gap-2 rounded-2xl border border-border/60 bg-card p-3 text-center text-xs shadow-card-soft">
        <Stat label="文章" value={user.counts.posts} />
        <Stat label="评论" value={user.counts.comments} />
      </section>

      {cannotEditAtAll && (
        <p className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
          <ShieldAlert className="mr-1 inline h-3.5 w-3.5" />
          目标是超级管理员，你（管理员）只能查看，不能修改。
        </p>
      )}

      <form noValidate onSubmit={save} className="space-y-5">
        {/* 基础信息 */}
        <Card title="基础信息" Icon={UserCircle2}>
          <Grid>
            <Field label="用户名">
              <Input value={user.username} disabled />
            </Field>
            <Field label="UID">
              <Input value={String(user.numericId)} disabled />
            </Field>
            <Field label="昵称">
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={40}
                disabled={cannotEditAtAll}
              />
            </Field>
            <Field label="邮箱">
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={cannotEditAtAll}
              />
            </Field>
            <Field label="角色">
              {cannotEditRole ? (
                <Input value={ROLE_LABEL[role]} disabled />
              ) : (
                <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                  <SelectTrigger className="h-9 w-full rounded-xl text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="USER">普通用户</SelectItem>
                    <SelectItem value="ADMIN">管理员</SelectItem>
                    <SelectItem value="SUPER_ADMIN">超级管理员</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </Field>
            <Field label="状态">
              <Select
                value={status}
                onValueChange={(v) => setStatus(v as Status)}
                disabled={cannotEditAtAll || isSelf}
              >
                <SelectTrigger className="h-9 w-full rounded-xl text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ACTIVE">ACTIVE 正常</SelectItem>
                  <SelectItem value="BANNED">BANNED 封禁</SelectItem>
                  <SelectItem value="PENDING">PENDING 待审核</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </Grid>
        </Card>

        {/* 个人资料 */}
        <Card title="个人资料" Icon={ImageIcon}>
          <Grid>
            <Field label="头像 URL">
              <div className="flex items-center gap-3">
                <span className="grid h-14 w-14 shrink-0 overflow-hidden rounded-full bg-muted ring-1 ring-border/60">
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={avatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-foreground/40">
                      <UserCircle2 className="h-6 w-6" />
                    </span>
                  )}
                </span>
                <Input
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://… 留空清空头像"
                  disabled={cannotEditAtAll}
                  className="font-mono text-xs"
                />
              </div>
            </Field>
            <Field label="主页背景 URL">
              <div className="flex items-center gap-3">
                <span className="grid h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-border/60">
                  {bannerUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={bannerUrl}
                      alt=""
                      className="h-full w-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-foreground/40">
                      <ImageIcon className="h-6 w-6" />
                    </span>
                  )}
                </span>
                <Input
                  value={bannerUrl}
                  onChange={(e) => setBannerUrl(e.target.value)}
                  placeholder="https://… 留空清空背景"
                  disabled={cannotEditAtAll}
                  className="font-mono text-xs"
                />
              </div>
            </Field>
          </Grid>
          <Field label="个人简介" full>
            <Textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={500}
              disabled={cannotEditAtAll}
              className="resize-none"
              placeholder="留空则不显示简介"
            />
            <p className="mt-1 text-[11px] text-foreground/45">{bio.length} / 500</p>
          </Field>
        </Card>

        {/* 隐私 */}
        <Card title="隐私" Icon={EyeOff}>
          <label className="flex items-start gap-3 rounded-xl border border-border/40 bg-background/50 p-3">
            <Switch checked={allowNsfw} onCheckedChange={setAllowNsfw} disabled={cannotEditAtAll} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">允许查看 NSFW 内容</p>
              <p className="mt-0.5 text-[11px] text-foreground/55">
                打开后该用户在前台可见所有 NSFW 标记的卡片与文章
              </p>
            </div>
          </label>
        </Card>

        {/* 保存（含上方所有 card 字段） */}
        <div className="sticky bottom-3 z-10 flex justify-end">
          <Button type="submit" disabled={saving || cannotEditAtAll}>
            <Save className="mr-1 h-3.5 w-3.5" />
            {saving ? '保存中…' : '保存所有修改'}
          </Button>
        </div>
      </form>

      {/* 安全（独立 form 与上方解耦） */}
      <Card title="安全 · 重置密码" Icon={KeyRound}>
        <p className="mb-3 text-[12px] leading-relaxed text-foreground/55">
          直接为该用户设置一个至少 6 位的新密码。开启「强制下次登录改密」时，
          该用户登录后会被引导到「账户安全」修改密码。
        </p>
        <Grid>
          <Field label="新密码">
            <Input
              type="password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              minLength={6}
              placeholder="至少 6 位"
              disabled={cannotEditAtAll}
            />
          </Field>
          <Field label="强制下次登录改密">
            <label className="inline-flex h-9 items-center gap-2 rounded-xl border border-border/40 bg-background/50 px-3 text-xs">
              <Switch
                checked={mustChange}
                onCheckedChange={setMustChange}
                disabled={cannotEditAtAll}
              />
              {mustChange ? '是' : '否'}
            </label>
          </Field>
        </Grid>
        <div className="mt-3 flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={resetPwd}
            disabled={resetting || cannotEditAtAll || newPwd.length < 6}
          >
            <ShieldCheck className="mr-1 h-3.5 w-3.5" />
            {resetting ? '重置中…' : '重置密码'}
          </Button>
        </div>
      </Card>

      {/* 危险区域 — 暂时只提供"清空头像/背景"快捷键，删除走列表页 */}
      <Card title="快捷清理" Icon={Trash2}>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={cannotEditAtAll || !user.avatarUrl}
            onClick={() => setAvatarUrl('')}
          >
            清空头像
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={cannotEditAtAll || !user.bannerUrl}
            onClick={() => setBannerUrl('')}
          >
            清空背景
          </Button>
          <p className="ml-auto text-[11px] text-foreground/45">
            点击仅清除编辑框；点上方「保存所有修改」生效
          </p>
        </div>
      </Card>
    </div>
  );
}

function Card({
  title,
  Icon,
  children,
}: {
  title: string;
  Icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft sm:p-5">
      <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold">
        <Icon className="h-4 w-4 text-primary" />
        {title}
      </h2>
      {children}
    </section>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

function Field({
  label,
  children,
  full,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <div className={full ? 'sm:col-span-2' : ''}>
      <Label className="mb-1.5 text-xs">{label}</Label>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <Calendar className="hidden h-3 w-3 text-foreground/30" />
      <span className="font-display text-base font-bold tabular-nums">{value}</span>
      <span className="text-[10px] text-foreground/55">{label}</span>
    </div>
  );
}
