'use client';

import { FormEvent, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, ShieldCheck, KeyRound, UserX, UserCheck, Trash2, Eye, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { api, apiPost, apiPatch, apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm, usePrompt } from '@/components/ui/confirm-dialog';
import { useBulkSelection } from '@/lib/hooks/use-bulk-selection';
import { BulkActionBar, RowCheckbox } from '@/components/ui/bulk-action-bar';
import { authorUrl } from '@/lib/url';
import { userRoleZh, userStatusZh } from '@/lib/status-zh';

type Role = 'USER' | 'ADMIN' | 'SUPER_ADMIN';
type Status = 'ACTIVE' | 'BANNED' | 'PENDING';

interface UserRow {
  id: string;
  numericId: number;
  username: string;
  displayName: string;
  email: string;
  role: Role;
  status: Status;
  avatarUrl: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

interface Props {
  initial: UserRow[];
  isSuperAdmin: boolean;
  currentUserId: string;
}

const STATUS_CLS: Record<Status, string> = {
  ACTIVE: 'bg-matcha-500/15 text-matcha-700',
  BANNED: 'bg-destructive/15 text-destructive',
  PENDING: 'bg-amber-500/15 text-amber-700',
};

export function UsersClient({ initial, isSuperAdmin, currentUserId }: Props) {
  const router = useRouter();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const [showCreate, setShowCreate] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('USER');
  const [creating, setCreating] = useState(false);

  // 批量选择：仅 SUPER_ADMIN 启用；当前账号永远不能被勾选
  const selectableIds = useMemo(
    () => initial.filter((u) => u.id !== currentUserId).map((u) => u.id),
    [initial, currentUserId],
  );
  const sel = useBulkSelection(selectableIds);
  const [bulkBusy, startBulk] = useTransition();

  async function create(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiPost('/api/admin/users', {
        username: username.trim(),
        displayName: displayName.trim(),
        email: email.trim(),
        password,
        role,
      });
      toast.success('已创建用户');
      setUsername('');
      setDisplayName('');
      setEmail('');
      setPassword('');
      setRole('USER');
      setShowCreate(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '创建失败');
    } finally {
      setCreating(false);
    }
  }

  async function changeRole(id: string, role: Role) {
    try {
      await apiPatch(`/api/admin/users/${id}`, { role });
      toast.success('已更新角色');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '操作失败');
    }
  }

  async function toggleBan(id: string, current: Status) {
    const next: Status = current === 'BANNED' ? 'ACTIVE' : 'BANNED';
    try {
      await apiPatch(`/api/admin/users/${id}`, { status: next });
      toast.success(next === 'BANNED' ? '已封禁' : '已解封');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '操作失败');
    }
  }

  async function resetPwd(id: string) {
    const pwd = await prompt({
      title: '重置该用户密码',
      description: '设置一个至少 6 位的临时密码。重置后用户首次登录会被强制改密。',
      placeholder: '至少 6 位',
      inputType: 'password',
      confirmText: '重置密码',
      validate: (v) => {
        if (v.length < 6) return '密码长度至少 6 位';
        return null;
      },
    });
    if (!pwd) return;
    try {
      await apiPatch(`/api/admin/users/${id}`, { password: pwd, mustChangePwd: true });
      toast.success('已重置密码，将提示用户首次登录改密');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '操作失败');
    }
  }

  async function remove(id: string) {
    if (
      !(await confirm({
        title: '删除该用户？',
        description: '该用户的文章、评论等关联内容将被级联删除或解除关联。此操作不可恢复。',
        tone: 'danger',
        confirmText: '删除用户',
      }))
    )
      return;
    try {
      await apiDelete(`/api/admin/users/${id}`);
      toast.success('已删除');
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '删除失败');
    }
  }

  async function removeBulk() {
    const idsToDelete = sel.selectedIds;
    if (idsToDelete.length === 0) return;
    if (
      !(await confirm({
        title: `删除 ${idsToDelete.length} 个用户？`,
        description:
          '所选用户的文章、评论等关联内容会被级联删除或解除关联。当前账号与最后一名超级管理员不会被删除。',
        tone: 'danger',
        confirmText: '全部删除',
      }))
    )
      return;
    startBulk(async () => {
      try {
        const r = await api<{ deleted: number; requested: number }>('/api/admin/users', {
          method: 'DELETE',
          body: { ids: idsToDelete },
        });
        toast.success(`已删除 ${r.deleted} 个`);
        sel.clear();
        router.refresh();
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : '批量删除失败');
      }
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold">用户管理</h1>
          <p className="mt-1 text-xs text-foreground/55">
            {isSuperAdmin
              ? '超级管理员可创建、调整角色、封禁、删除用户'
              : '管理员可查看用户与发起封禁'}
          </p>
        </div>
        {isSuperAdmin && (
          <Button onClick={() => setShowCreate((v) => !v)}>
            <Plus className="mr-1 h-3.5 w-3.5" />
            {showCreate ? '关闭表单' : '新建用户'}
          </Button>
        )}
      </header>

      {showCreate && isSuperAdmin && (
        <form
          noValidate
          onSubmit={create}
          className="grid gap-3 rounded-2xl border border-border/60 bg-card p-4 shadow-card-soft sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="space-y-1">
            <Label className="text-xs">用户名</Label>
            <Input value={username} onChange={(e) => setUsername(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">昵称</Label>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">邮箱</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">初始密码</Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">角色</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Role)}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="USER">普通用户</SelectItem>
                <SelectItem value="ADMIN">管理员</SelectItem>
                <SelectItem value="SUPER_ADMIN">超级管理员</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="submit" disabled={creating} className="w-full">
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              创建
            </Button>
          </div>
        </form>
      )}

      {isSuperAdmin && (
        <BulkActionBar
          count={sel.count}
          allVisible={selectableIds.length}
          onSelectAll={sel.selectAll}
          onClear={sel.clear}
          primaryAction={{
            label: `删除所选 (${sel.count})`,
            onClick: removeBulk,
            tone: 'danger',
            busy: bulkBusy,
          }}
        />
      )}

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-card-soft">
        <table className="w-full text-sm">
          <thead className="border-b border-border/60 bg-muted/40 text-xs text-foreground/55">
            <tr>
              {isSuperAdmin && (
                <th className="w-9 px-3 py-2">
                  <RowCheckbox
                    checked={sel.allSelected}
                    indeterminate={sel.someSelected}
                    onChange={sel.toggleAll}
                    aria-label="全选当前页"
                    disabled={selectableIds.length === 0}
                  />
                </th>
              )}
              <th className="px-3 py-2 text-left">ID</th>
              <th className="px-4 py-2 text-left">用户</th>
              <th className="px-3 py-2 text-left">邮箱</th>
              <th className="px-3 py-2 text-left">角色</th>
              <th className="px-3 py-2 text-left">状态</th>
              <th className="px-3 py-2 text-left">最近登录</th>
              <th className="px-3 py-2 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/40">
            {initial.map((u) => {
              const isSelf = u.id === currentUserId;
              const checked = sel.isSelected(u.id);
              return (
                <tr key={u.id} className={checked ? 'bg-primary/[0.04]' : undefined}>
                  {isSuperAdmin && (
                    <td className="px-3 py-2.5">
                      {isSelf ? (
                        <span className="text-[10px] text-foreground/30">—</span>
                      ) : (
                        <RowCheckbox
                          checked={checked}
                          onChange={() => sel.toggle(u.id)}
                          aria-label={`选择「${u.displayName}」`}
                        />
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2.5 text-xs tabular-nums text-foreground/55">
                    #{u.numericId}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-medium">{u.displayName}</div>
                    <div className="text-[11px] text-foreground/45">@{u.username}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-foreground/65">{u.email}</td>
                  <td className="px-3 py-2.5 text-xs">
                    {isSuperAdmin && u.id !== currentUserId ? (
                      <Select value={u.role} onValueChange={(v) => changeRole(u.id, v as Role)}>
                        <SelectTrigger className="h-7 w-32 rounded-md text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="USER">普通用户</SelectItem>
                          <SelectItem value="ADMIN">管理员</SelectItem>
                          <SelectItem value="SUPER_ADMIN">超级管理员</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      userRoleZh(u.role)
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-xs">
                    <span className={`rounded-full px-2 py-0.5 ${STATUS_CLS[u.status]}`}>
                      {userStatusZh(u.status).label}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-[11px] text-foreground/55">
                    {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('zh-CN') : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-2">
                      <Link
                        href={`/admin/users/${u.id}/edit`}
                        title="编辑用户资料"
                        className="text-xs text-foreground/65 hover:text-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Link>
                      <Link
                        href={authorUrl(u.username)}
                        target="_blank"
                        rel="noopener"
                        title="查看公开主页"
                        className="text-xs text-foreground/65 hover:text-primary"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </Link>
                      {isSuperAdmin && u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => resetPwd(u.id)}
                          className="text-xs text-primary hover:underline"
                          title="重置密码"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => toggleBan(u.id, u.status)}
                          className="text-xs hover:text-destructive"
                          title={u.status === 'BANNED' ? '解封' : '封禁'}
                        >
                          {u.status === 'BANNED' ? (
                            <UserCheck className="h-3.5 w-3.5" />
                          ) : (
                            <UserX className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}
                      {isSuperAdmin && u.id !== currentUserId && (
                        <button
                          type="button"
                          onClick={() => remove(u.id)}
                          className="text-xs text-destructive hover:underline"
                          title="删除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
