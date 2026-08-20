import { CommentsClient } from './comments-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '评论审核' };

export default function CommentsAdminPage() {
  return <CommentsClient />;
}
