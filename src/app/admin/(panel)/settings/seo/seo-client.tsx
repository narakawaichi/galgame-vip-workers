'use client';

import { FormEvent, useState } from 'react';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { SettingsCard, SettingsHeader, Field } from '@/components/admin/settings/settings-bits';
import { api, ApiError } from '@/lib/fetcher';

/**
 * 设置 → SEO：站点级默认的 title / description / keywords。
 *
 * 单页详情页可以通过 frontmatter 或 SEO 字段覆盖。这里只是兜底默认值。
 */

export interface SeoInitial {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
}

export function SeoClient({ initial }: { initial: SeoInitial }) {
  const [s, setS] = useState<SeoInitial>(initial);
  const [submitting, setSubmitting] = useState(false);

  function patch<K extends keyof SeoInitial>(k: K, v: SeoInitial[K]) {
    setS((prev) => ({ ...prev, [k]: v }));
  }

  async function save(e?: FormEvent) {
    e?.preventDefault();
    setSubmitting(true);
    try {
      await api(`/api/admin/site`, {
        method: 'PUT',
        body: {
          seoTitle: s.seoTitle,
          seoDescription: s.seoDescription,
          seoKeywords: s.seoKeywords,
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
    <form noValidate onSubmit={save} className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader
        title="SEO"
        description="这里的 TDK 会作为全站默认值；分类、标签和文章标题会自动追加默认标题，单篇文章 / 页面可在编辑时覆盖"
        submitting={submitting}
        onSubmit={save}
      />

      <SettingsCard title="默认元信息" Icon={Search} twoColumns={false}>
        <Field
          label="默认标题"
          hint="留空使用「站点名称」；未单独设置 SEO 的页面会将它作为标题后缀"
        >
          <Input
            value={s.seoTitle}
            onChange={(e) => patch('seoTitle', e.target.value)}
            maxLength={200}
          />
        </Field>
        <Field label="默认关键字" hint="逗号分隔，用于 <meta name=keywords>">
          <Input
            value={s.seoKeywords}
            onChange={(e) => patch('seoKeywords', e.target.value)}
            maxLength={500}
          />
        </Field>
        <Field label="默认描述" hint="约 80–160 字最佳；用于搜索结果摘要">
          <Textarea
            rows={3}
            value={s.seoDescription}
            onChange={(e) => patch('seoDescription', e.target.value)}
            maxLength={500}
            className="resize-none"
          />
        </Field>
      </SettingsCard>
    </form>
  );
}
