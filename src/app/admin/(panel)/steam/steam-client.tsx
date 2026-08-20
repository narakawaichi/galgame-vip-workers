'use client';

import { FormEvent, useState } from 'react';
import { Save, Gamepad2, ExternalLink, Info } from 'lucide-react';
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
import { api, ApiError } from '@/lib/fetcher';
import { FloatingSaveBar } from '@/components/admin/floating-save-bar';

interface InitialSteam {
  language: string;
  countryCode: string;
  cacheTtl: number;
  pageSize: number;
  paginationMode: 'LINK' | 'AJAX';
  hasApiKey: boolean;
}

export function SteamConfigClient({ initial }: { initial: InitialSteam }) {
  const [apiKey, setApiKey] = useState('');
  const [language, setLanguage] = useState(initial.language);
  const [countryCode, setCountryCode] = useState(initial.countryCode);
  const [cacheTtl, setCacheTtl] = useState(initial.cacheTtl);
  const [pageSize, setPageSize] = useState(initial.pageSize);
  const [paginationMode, setPaginationMode] = useState<'LINK' | 'AJAX'>(initial.paginationMode);
  const [hasApiKey, setHasApiKey] = useState(initial.hasApiKey);
  const [submitting, setSubmitting] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {
        language,
        countryCode,
        cacheTtl,
        pageSize,
        paginationMode,
      };
      if (apiKey.trim() === 'CLEAR') {
        body.apiKey = null;
      } else if (apiKey.trim()) {
        body.apiKey = apiKey.trim();
      }
      const r = await api<{ hasApiKey: boolean }>(`/api/admin/steam`, {
        method: 'PUT',
        body,
      });
      setHasApiKey(r.hasApiKey);
      setApiKey('');
      toast.success('已保存');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={save} className="max-w-2xl space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold">
          <Gamepad2 className="mr-1.5 inline h-6 w-6 text-fuji-500" />
          Steam 集成
        </h1>
        <p className="mt-1 text-xs text-foreground/55">
          API Key 经 KMS 加密落库；语言 / 国家影响 appdetails 抓取参数
        </p>
      </header>

      <section className="space-y-4 rounded-2xl border border-border/60 bg-card p-5 shadow-card-soft">
        <div className="space-y-1.5">
          <Label className="text-xs">
            Steam Web API Key
            {hasApiKey && (
              <span className="ml-2 rounded bg-matcha-500/15 px-1.5 py-0.5 text-[10px] text-matcha-700">
                已配置
              </span>
            )}
          </Label>
          <Input
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={
              hasApiKey
                ? '已保存，留空表示不变；输入 CLEAR 可清除'
                : '从 Steam 开发者中心申请，详见下方指引'
            }
            autoComplete="off"
            type="password"
          />
          {/* 申请指引 */}
          <div className="mt-2 rounded-xl border border-border/50 bg-muted/30 p-3 text-[11px] leading-relaxed text-foreground/65">
            <div className="mb-1.5 flex items-center gap-1 text-foreground/85">
              <Info className="h-3.5 w-3.5 text-fuji-500" />
              <span className="font-medium">如何获取 API Key</span>
            </div>
            <ol className="ml-4 list-decimal space-y-0.5">
              <li>登录任意 Steam 账号（建议使用小号或专门用于站点抓取的账号）</li>
              <li>
                打开{' '}
                <a
                  href="https://steamcommunity.com/dev/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-primary hover:underline"
                >
                  steamcommunity.com/dev/apikey
                  <ExternalLink className="h-3 w-3" />
                </a>
              </li>
              <li>
                在「Domain Name」处填入你的站点域名（如{' '}
                <code className="rounded bg-foreground/5 px-1">example.com</code>），勾选服务条款 →
                注册
              </li>
              <li>复制页面顶部 32 位 16 进制 Key 粘贴到上方输入框 → 保存</li>
              <li>
                如果只看到「Access Denied」，账号需先充值 ≥ $5 商店金额或解锁限制（这是 Steam
                反羊毛规则）
              </li>
            </ol>
            <p className="mt-2 text-foreground/55">
              注：Key 经 KMS 加密落库，仅服务端用于签名 Steam Web API 请求，前端永远拿不到明文。
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label className="text-xs">语言</Label>
            <Select value={language} onValueChange={setLanguage}>
              <SelectTrigger className="h-9 w-full rounded-xl text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="schinese">简体中文</SelectItem>
                <SelectItem value="tchinese">繁体中文</SelectItem>
                <SelectItem value="english">English</SelectItem>
                <SelectItem value="japanese">日本語</SelectItem>
                <SelectItem value="korean">한국어</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">国家代码</Label>
            <Input
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value.toUpperCase())}
              maxLength={2}
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">缓存 TTL（秒）</Label>
            <Input
              type="number"
              min={60}
              max={604800}
              value={cacheTtl}
              onChange={(e) => setCacheTtl(Number(e.target.value) || 86400)}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label className="text-xs">用户中心每页游戏数</Label>
            <Input
              type="number"
              min={1}
              max={60}
              value={pageSize}
              onChange={(e) => setPageSize(Math.min(60, Math.max(1, Number(e.target.value) || 9)))}
            />
            <p className="text-[11px] text-foreground/45">
              控制游戏库、心愿单、最近游玩列表；默认 9 个。
            </p>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">用户中心翻页方式</Label>
            <Select
              value={paginationMode}
              onValueChange={(v) => setPaginationMode(v as 'LINK' | 'AJAX')}
            >
              <SelectTrigger className="h-9 w-full rounded-xl text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="LINK">普通链接翻页</SelectItem>
                <SelectItem value="AJAX">Ajax 无刷新翻页</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-[11px] text-foreground/45">
              仅作用于 Steam 用户中心页面，不影响文章列表分页。
            </p>
          </div>
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={submitting}>
            <Save className="mr-1 h-3.5 w-3.5" />
            {submitting ? '保存中…' : '保存配置'}
          </Button>
          <FloatingSaveBar submitting={submitting} label="保存配置" />
        </div>
      </section>
    </form>
  );
}
