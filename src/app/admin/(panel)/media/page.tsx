import { MediaClient } from './media-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: '媒体库' };

export default function MediaAdminPage() {
  return <MediaClient />;
}
