import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';
export const metadata = { title: '友情链接' };

export default async function AdminLinksPage() {
  redirect('/admin/links');
}
