'use client';

import { FormEvent, useState } from 'react';
import { Loader2, Send, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api, apiPost, ApiError } from '@/lib/fetcher';
import type { FriendLinkCategory } from '@/lib/friend-links-repository';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface InspectResult {
  name: string;
  description: string | null;
  logoUrl: string | null;
}

export function FriendApplyForm({
  notice,
  categories,
}: {
  notice: string;
  categories: FriendLinkCategory[];
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState(categories[0]?.name ?? '友情链接');
  const [submitting, setSubmitting] = useState(false);
  const [inspecting, setInspecting] = useState(false);

  async function inspect() {
    if (!url.trim()) {
      toast.error('请先填写站点地址');
      return;
    }
    setInspecting(true);
    try {
      const result = await api<InspectResult>(
        `/api/public/links/inspect?url=${encodeURIComponent(url.trim())}`,
      );
      if (!name.trim()) setName(result.name);
      if (!description.trim() && result.description) setDescription(result.description);
      if (!logoUrl.trim() && result.logoUrl) setLogoUrl(result.logoUrl);
      toast.success('已抓取站点信息，请确认后提交');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '抓取失败，请手动填写');
    } finally {
      setInspecting(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !url.trim()) {
      toast.error('请填写站点名称与地址');
      return;
    }
    setSubmitting(true);
    try {
      await apiPost('/api/public/links/apply', {
        name: name.trim(),
        url: url.trim(),
        logoUrl: logoUrl.trim() || null,
        description: description.trim() || null,
        email: email.trim() || null,
        category,
      });
      toast.success('申请已提交，等待管理员审核');
      setName('');
      setUrl('');
      setLogoUrl('');
      setDescription('');
      setEmail('');
      setCategory(categories[0]?.name ?? '友情链接');
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : '提交失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft">
      <h2 className="font-display text-lg font-semibold">申请友情链接</h2>
      {notice && <p className="mt-1 whitespace-pre-wrap text-xs text-foreground/65">{notice}</p>}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com"
          maxLength={1024}
          className="flex-1"
        />
        <Button type="button" variant="outline" onClick={inspect} disabled={inspecting || !url.trim()}>
          {inspecting ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Wand2 className="mr-1 h-3.5 w-3.5" />}
          {inspecting ? '抓取中...' : '抓取站点信息'}
        </Button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Input value={name} onChange={(event) => setName(event.target.value)} placeholder="站点名称" maxLength={100} />
        <Input value={email} onChange={(event) => setEmail(event.target.value)} placeholder="联系邮箱（可选）" maxLength={200} type="email" />
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger aria-label="友情链接分类">
            <SelectValue placeholder="选择友情链接分类" />
          </SelectTrigger>
          <SelectContent>
            {categories.map((item) => (
              <SelectItem key={item.id} value={item.name}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} placeholder="Logo / Favicon URL（可选）" maxLength={1024} className="sm:col-span-2" />
      </div>
      <Textarea value={description} onChange={(event) => setDescription(event.target.value)} placeholder="站点简介（可选）" maxLength={2000} rows={3} className="mt-3 resize-none" />
      <div className="mt-3 flex justify-end">
        <Button type="submit" disabled={submitting}>
          <Send className="mr-1 h-3.5 w-3.5" />
          {submitting ? '提交中...' : '提交申请'}
        </Button>
      </div>
    </form>
  );
}
