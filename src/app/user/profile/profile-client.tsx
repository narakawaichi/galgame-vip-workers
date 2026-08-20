'use client';

/**
 * 用户中心 · 个人资料（v2，已拆分）
 *
 *  本页只负责：昵称 + 个人简介（编辑保存到 /api/auth/profile）
 *
 *  原来同页内的「修改密码 / 修改邮箱 / 第三方登录绑定」迁移到 /user/security；
 *  「允许查看 NSFW 内容」迁移到 /user/privacy；
 *  「头像 / 个人主页背景」由 UserCenterShell 顶部的大 hero 接管（点击即换图）。
 */

import { FormEvent, useState } from 'react';
import { Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ApiError, api } from '@/lib/fetcher';

interface InitialUser {
  username: string;
  numericId: number;
  displayName: string;
  email: string;
  bio: string | null;
}

export function ProfileClient({ initialUser }: { initialUser: InitialUser }) {
  const [displayName, setDisplayName] = useState(initialUser.displayName);
  const [bio, setBio] = useState(initialUser.bio ?? '');
  const [saving, setSaving] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api('/api/auth/profile', {
        method: 'PATCH',
        body: { displayName: displayName.trim(), bio: bio.trim() || null },
      });
      toast.success('资料已更新');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={save}
      className="space-y-5 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft sm:p-6"
    >
      <header>
        <h1 className="font-display text-xl font-semibold">个人资料</h1>
        <p className="mt-1 text-sm text-foreground/55">
          这些信息会显示在公开主页和评论区。头像和背景请到顶部 hero 区直接点击更换。
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>用户名（不可改）</Label>
          <Input value={initialUser.username} disabled />
        </div>
        <div className="space-y-1.5">
          <Label>UID（不可改）</Label>
          <Input value={String(initialUser.numericId)} disabled />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="displayName">昵称</Label>
          <Input
            id="displayName"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={40}
            placeholder="显示在文章作者、评论区与 author 主页"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bio">个人简介</Label>
        <Textarea
          id="bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={4}
          maxLength={500}
          placeholder="一句话介绍你自己，会显示在 author 主页"
          className="resize-none"
        />
        <p className="text-[11px] text-foreground/45">{bio.length} / 500</p>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          <Save className="mr-1 h-3.5 w-3.5" />
          {saving ? '保存中…' : '保存资料'}
        </Button>
      </div>
    </form>
  );
}
