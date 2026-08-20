'use client';

import { FormEvent, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { apiPost, ApiError } from '@/lib/fetcher';

interface LoginResponse {
  id: string;
  username: string;
  role: 'USER' | 'ADMIN' | 'SUPER_ADMIN';
  mustChangePwd: boolean;
}

export function AdminLoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const redirect = search.get('redirect') || '/admin/dashboard';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const r = await apiPost<LoginResponse>('/api/auth/login', {
        identifier: identifier.trim(),
        password,
      });
      if (r.role === 'USER') {
        toast.error('当前账号没有后台访问权限');
        return;
      }
      toast.success('登录成功');
      router.replace(redirect);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '登录失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="identifier">用户名 / 邮箱</Label>
        <Input
          id="identifier"
          autoComplete="username"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          maxLength={200}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">密码</Label>
        <Input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button type="submit" className="w-full" disabled={submitting}>
        <LogIn className="mr-1 h-3.5 w-3.5" />
        {submitting ? '登录中…' : '登录后台'}
      </Button>
      <p className="text-center text-[11px] text-foreground/45">
        连续 5 次输入错误将锁定 IP 10 分钟，可在后台修改阈值
      </p>
    </form>
  );
}
