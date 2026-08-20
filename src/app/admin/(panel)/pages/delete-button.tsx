'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';

/**
 * 后台页面列表的删除按钮（客户端组件）。
 */
export function DeletePageButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();

  async function onClick() {
    const ok = await confirm({
      title: '删除该页面？',
      description: `「${title}」将被永久删除，不可恢复。`,
      tone: 'danger',
      confirmText: '删除',
    });
    if (!ok) return;
    start(async () => {
      try {
        await apiDelete(`/api/admin/pages/${id}`);
        toast.success('已删除');
        router.refresh();
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : '删除失败');
      }
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      title="删除"
      className="grid h-7 w-7 place-items-center rounded-md text-foreground/65 transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}
