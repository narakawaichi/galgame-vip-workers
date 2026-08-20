import { notFound } from 'next/navigation';
import { findAdminPage } from '@/lib/pages-menus-repository';
import { PageEditor } from '../../page-editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: '编辑页面' };

export default async function EditPagePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await findAdminPage(id);
  if (!p) notFound();
  return (
    <PageEditor
      mode="edit"
      initial={{
        id: p.id,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt ?? '',
        contentHtml: p.contentHtml,
        coverUrl: p.coverUrl ?? '',
        seoTitle: p.seoTitle ?? '',
        seoDesc: p.seoDesc ?? '',
        seoKeywords: p.seoKeywords ?? '',
        status: p.status as 'DRAFT' | 'PUBLISHED' | 'PRIVATE' | 'TRASH',
      }}
    />
  );
}
