'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { apiDelete, ApiError } from '@/lib/fetcher';
import { useConfirm } from '@/components/ui/confirm-dialog';

/**
 * 后台文章列表的删除按钮（客户端组件）。
 * 弹出统一 ConfirmDialog，调用 DELETE /api/admin/posts/[id]，成功后刷新本路由。
 */
export function DeletePostButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [pending, start] = useTransition();

  async function onClick() {
    const ok = await confirm({
      title: '删除该文章？',
      description: `「${title}」将被永久删除，不可恢复。`,
      tone: 'danger',
      confirmText: '删除',
    });
    if (!ok) return;
    start(async () => {
      try {
        await apiDelete(`/api/admin/posts/${id}`);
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
