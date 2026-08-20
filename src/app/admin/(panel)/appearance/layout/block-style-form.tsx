'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FormSelect } from '@/components/ui/form-select';
import { ImageUploadField } from '@/components/admin/image-upload-field';
import type { BlockStyle } from '@/lib/layout/types';

interface Props {
  style: BlockStyle;
  onPatch: (patch: Partial<BlockStyle>) => void;
}

/**
 * 块通用样式编辑：背景 / 容器宽度 / 圆角 / 阴影 / 间距 / 文本对齐与色
 *
 * 与前台 BlockShell 中的渲染规则一一对应，避免「编辑器看到的样式」与「前台真实样式」错位。
 */
export function BlockStyleForm({ style, onPatch }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <Field label="容器宽度">
        <FormSelect
          value={style.containerWidth}
          onValueChange={(value) =>
            onPatch({ containerWidth: value as BlockStyle['containerWidth'] })
          }
          triggerClassName="h-9 w-full"
          options={[
            { value: 'narrow', label: '窄（max-w-3xl，~768px）' },
            { value: 'normal', label: '默认（container）' },
            { value: 'wide', label: '宽（max-w-7xl，~1280px）' },
            { value: 'full', label: '全宽（无 padding）' },
          ]}
        />
      </Field>
      <Field label="文本对齐">
        <FormSelect
          value={style.textAlign}
          onValueChange={(value) => onPatch({ textAlign: value as BlockStyle['textAlign'] })}
          triggerClassName="h-9 w-full"
          options={[
            { value: 'left', label: '左对齐' },
            { value: 'center', label: '居中' },
            { value: 'right', label: '右对齐' },
          ]}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3 md:col-span-2">
        <Field label={`上下内边距：${style.paddingY}px`}>
          <input
            type="range"
            min={0}
            max={200}
            value={style.paddingY}
            onChange={(e) => onPatch({ paddingY: Number(e.target.value) })}
            className="w-full"
          />
        </Field>
        <Field label={`上下外边距：${style.marginY}px`}>
          <input
            type="range"
            min={0}
            max={200}
            value={style.marginY}
            onChange={(e) => onPatch({ marginY: Number(e.target.value) })}
            className="w-full"
          />
        </Field>
        <Field label={`圆角：${style.borderRadius}px`}>
          <input
            type="range"
            min={0}
            max={48}
            value={style.borderRadius}
            onChange={(e) => onPatch({ borderRadius: Number(e.target.value) })}
            className="w-full"
          />
        </Field>
        <Field label="阴影">
          <FormSelect
            value={style.shadow}
            onValueChange={(value) => onPatch({ shadow: value as BlockStyle['shadow'] })}
            triggerClassName="h-9 w-full"
            options={[
              { value: 'none', label: '无' },
              { value: 'soft', label: '柔和' },
              { value: 'float', label: '悬浮' },
            ]}
          />
        </Field>
      </div>

      <div className="rounded-xl border border-border/40 bg-background/40 p-3 md:col-span-2">
        <Label className="mb-2 block text-xs font-semibold text-foreground/70">背景</Label>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <Field label="类型">
            <FormSelect
              value={style.bgKind}
              onValueChange={(value) => onPatch({ bgKind: value as BlockStyle['bgKind'] })}
              triggerClassName="h-9 w-full"
              options={[
                { value: 'none', label: '无' },
                { value: 'solid', label: '纯色' },
                { value: 'gradient', label: '渐变' },
                { value: 'image', label: '图片' },
              ]}
            />
          </Field>

          {style.bgKind === 'solid' && (
            <ColorField
              label="背景色"
              value={style.bgColor ?? '#ffffff'}
              onChange={(v) => onPatch({ bgColor: v })}
            />
          )}

          {style.bgKind === 'gradient' && (
            <>
              <ColorField
                label="渐变起始色"
                value={style.bgColor ?? '#ffffff'}
                onChange={(v) => onPatch({ bgColor: v })}
              />
              <ColorField
                label="渐变结束色"
                value={style.bgGradientTo ?? '#000000'}
                onChange={(v) => onPatch({ bgGradientTo: v })}
              />
              <Field label="渐变方向">
                <FormSelect
                  value={style.bgGradientDir}
                  onValueChange={(value) =>
                    onPatch({ bgGradientDir: value as BlockStyle['bgGradientDir'] })
                  }
                  triggerClassName="h-9 w-full"
                  options={[
                    { value: 'to-r', label: '→ 向右' },
                    { value: 'to-br', label: '↘ 向右下' },
                    { value: 'to-b', label: '↓ 向下' },
                    { value: 'to-bl', label: '↙ 向左下' },
                  ]}
                />
              </Field>
            </>
          )}

          {style.bgKind === 'image' && (
            <>
              <div className="md:col-span-2">
                <ImageUploadField
                  label="背景图"
                  hint="建议 1600×900 横版"
                  value={style.bgImageUrl ?? ''}
                  onChange={(v) => onPatch({ bgImageUrl: v || null })}
                  shape="wide"
                />
              </div>
              <Field label={`蒙层不透明度：${style.bgImageOverlay}%`}>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={style.bgImageOverlay}
                  onChange={(e) => onPatch({ bgImageOverlay: Number(e.target.value) })}
                  className="w-full"
                />
              </Field>
            </>
          )}
        </div>
      </div>

      <ColorField
        label="文本主色（留空跟随主题）"
        value={style.textColor ?? ''}
        onChange={(v) => onPatch({ textColor: v || null })}
        allowEmpty
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-foreground/70">{label}</span>
      {children}
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
  allowEmpty = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  allowEmpty?: boolean;
}) {
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={allowEmpty ? '留空表示跟随主题' : '#7D66BE'}
          maxLength={20}
        />
        <input
          type="color"
          value={value || '#7D66BE'}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 cursor-pointer rounded-xl border border-border"
        />
      </div>
    </Field>
  );
}
