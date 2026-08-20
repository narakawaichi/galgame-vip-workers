import type { Metadata } from 'next';
import { DownloadReportsClient } from './reports-client';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '资源失效反馈' };

export default function DownloadReportsPage() {
  return <DownloadReportsClient />;
}
