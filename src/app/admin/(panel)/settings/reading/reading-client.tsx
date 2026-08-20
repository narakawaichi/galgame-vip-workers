'use client';

import { FormEvent, useState } from 'react';
import { MessageSquare, ShieldAlert, BookOpen } from 'lucide-react';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import {
  SettingsCard,
  SettingsHeader,
  Field,
  ToggleField,
} from '@/components/admin/settings/settings-bits';
import { api, ApiError } from '@/lib/fetcher';

/**
 * 设置 → 阅读与评论：
 *  - 评论：开关、是否需登录、审核模式
 *  - NSFW：BLUR / BLOCK / OFF 三种前台过滤策略
 *
 *  注：以前包含的「开放注册 / 邮箱验证 / 邮箱登录」三项已迁到「设置 → 登录注册」，
 *  与第三方登录、邀请码等准入策略集中管理。
 */

export interface ReadingInitial {
  enableComment: boolean;
  commentNeedLogin: boolean;
  commentAuditMode: 'AUTO' | 'MANUAL';
  nsfwMode: 'BLUR' | 'BLOCK' | 'OFF';
  publicPageSize: number;
  publicPaginationMode: 'LINK' | 'AJAX';
}

export function ReadingClient({ initial }: { initial: ReadingInitial }) {
  const [s, setS] = useState<ReadingInitial>(initial);
  const [submitting, setSubmitting] = useState(false);

  function patch<K extends keyof ReadingInitial>(k: K, v: ReadingInitial[K]) {
    setS((prev) => ({ ...prev, [k]: v }));
  }

  async function save(e?: FormEvent) {
    e?.preventDefault();
    setSubmitting(true);
    try {
      await api(`/api/admin/site`, {
        method: 'PUT',
        body: {
          enableComment: s.enableComment,
          commentNeedLogin: s.commentNeedLogin,
          commentAuditMode: s.commentAuditMode,
          nsfwMode: s.nsfwMode,
          publicPageSize: s.publicPageSize,
          publicPaginationMode: s.publicPaginationMode,
        },
      });
      toast.success('已保存，前台 60s 内生效');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : '保存失败');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form noValidate onSubmit={save} className="mx-auto max-w-5xl space-y-5">
      <SettingsHeader
        title="阅读与评论"
        description="评论审核、前台分页和 NSFW 内容策略（账号注册相关请到「登录注册」页）"
        submitting={submitting}
        onSubmit={save}
      />

      <SettingsCard title="评论" Icon={MessageSquare}>
        <ToggleField
          label="启用评论"
          checked={s.enableComment}
          onChange={(v) => patch('enableComment', v)}
        />
        <ToggleField
          label="评论需登录后才能发表"
          checked={s.commentNeedLogin}
          onChange={(v) => patch('commentNeedLogin', v)}
        />
        <Field label="评论审核模式" fullWidth>
          <Select
            value={s.commentAuditMode}
            onValueChange={(v) => patch('commentAuditMode', v as 'AUTO' | 'MANUAL')}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="AUTO">自动通过</SelectItem>
              <SelectItem value="MANUAL">人工审核</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </SettingsCard>

      <SettingsCard
        title="前台分页"
        Icon={BookOpen}
        description="控制搜索页、分类页、标签页等前台列表的默认显示数量和翻页方式。"
      >
        <Field label="每页文章数量" hint="默认 15；前台统一按此数量分页。" fullWidth>
          <Input
            type="number"
            min={1}
            max={60}
            value={s.publicPageSize}
            onChange={(e) =>
              patch('publicPageSize', Math.min(60, Math.max(1, Number(e.target.value) || 15)))
            }
          />
        </Field>
        <Field
          label="翻页方式"
          hint="数字按钮始终显示；Ajax 模式会在支持的筛选条中使用无刷新切换。"
          fullWidth
        >
          <Select
            value={s.publicPaginationMode}
            onValueChange={(v) => patch('publicPaginationMode', v as 'LINK' | 'AJAX')}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="LINK">普通链接翻页</SelectItem>
              <SelectItem value="AJAX">Ajax 无刷新翻页</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </SettingsCard>

      <SettingsCard
        title="NSFW 内容"
        Icon={ShieldAlert}
        description="决定标记为 NSFW 的文章在前台的可见策略；用户需在「用户中心 → 账户资料」主动开启「允许查看 NSFW 内容」后才会被前端透出。未登录访客一律不会被询问。"
      >
        <Field label="过滤模式" fullWidth>
          <Select
            value={s.nsfwMode}
            onValueChange={(v) => patch('nsfwMode', v as 'BLUR' | 'BLOCK' | 'OFF')}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="BLUR">
                BLUR — 默认：未登录完全不可见；已登录未开关者看到模糊卡片，提示去用户中心开启
              </SelectItem>
              <SelectItem value="BLOCK">
                BLOCK — 严格：未登录不可见，已登录但未开关也不可见；仅开关用户可见
              </SelectItem>
              <SelectItem value="OFF">OFF — 不过滤：所有访客直接可见（仅调试环境建议）</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </SettingsCard>
    </form>
  );
}
