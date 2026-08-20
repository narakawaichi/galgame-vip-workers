'use client';

import { useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { submitDownloadReport } from '@/lib/download-tracking';
import { cn } from '@/lib/utils';

/** 下载行上的轻量失效反馈入口，使用统一 Radix/shadcn Dialog。 */
export function DownloadReportButton({
  linkId,
  className,
}: {
  linkId: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (submitting) return;
    setSubmitting(true);
    const result = await submitDownloadReport(linkId, reason);
    setSubmitting(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    setOpen(false);
    setReason('');
    toast.success(result.duplicate ? '该资源已有待处理反馈' : '感谢反馈，运营会尽快处理');
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] text-foreground/45 transition-colors',
          'hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-300',
          className,
        )}
        title="报告资源失效"
      >
        <AlertTriangle className="h-2.5 w-2.5" />
        资源失效？
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle className="inline-flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-rose-500" />
              报告资源失效
            </DialogTitle>
            <DialogDescription>
              如果链接无法打开或提取码错误，可以告诉我们具体情况。
            </DialogDescription>
          </DialogHeader>
          <textarea
            value={reason}
            onChange={(event) => setReason(event.target.value.slice(0, 500))}
            rows={4}
            placeholder="失效详情（选填）"
            className="w-full resize-none rounded-lg border border-border/60 bg-background px-3 py-2 text-sm outline-none focus:border-primary/60 focus:ring-2 focus:ring-primary/20"
          />
          <div className="text-right text-[11px] text-foreground/45">{reason.length}/500</div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={submitting}>
              取消
            </Button>
            <Button type="button" variant="destructive" onClick={() => void submit()} disabled={submitting}>
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? '提交中' : '提交反馈'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
