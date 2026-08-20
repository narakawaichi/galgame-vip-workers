'use client';

import { useState } from 'react';
import {
  Download,
  Copy,
  Check,
  KeyRound,
  Lock,
  FileArchive,
  ExternalLink,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { recordDownloadClick } from '@/lib/download-tracking';
import { DownloadReportButton } from '@/components/public/download-report-button';
import { MagnetButton, isMagneticLink } from '@/components/public/magnet-button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

/**
 * 写真文章页的下载源区块。
 *
 * 现在默认只展示一个「获取下载地址」按钮，避免资源较多时把文章侧栏撑得过长；
 * 资源明细统一放进弹窗里按条展示。
 */
export interface PhotoDownloadItem {
  id: string;
  label: string;
  url: string;
  password: string | null;
  unzipPassword: string | null;
  size: string | null;
  note: string | null;
  /** 累计下载点击次数（可选） */
  clickCount?: number;
}

export function PhotoDownloads({
  items,
  title = '资源下载',
  description,
  dialogTitle = title,
  buttonLabel = '获取下载地址',
}: {
  items: PhotoDownloadItem[];
  title?: string;
  description?: string;
  dialogTitle?: string;
  buttonLabel?: string;
}) {
  const [open, setOpen] = useState(false);

  if (items.length === 0) return null;
  const desc = description ?? `共 ${items.length} 个资源，点击按钮后在弹窗里查看全部下载地址。`;

  return (
    <>
      <section className="rounded-2xl border border-border/60 bg-gradient-to-br from-fuji-50/40 to-sakura-50/40 p-5 shadow-card-soft dark:from-fuji-900/15 dark:to-sakura-900/15">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="inline-flex items-center gap-2 font-display text-lg font-semibold">
              <FileArchive className="h-5 w-5 text-primary" />
              {title}
            </h2>
            <p className="mt-1 text-xs text-foreground/55">{desc}</p>
          </div>

          <button
            type="button"
            onClick={() => setOpen(true)}
            className="tappable inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-card-soft transition hover:opacity-90"
          >
            <Download className="h-4 w-4" />
            {buttonLabel}
          </button>
        </header>
      </section>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent size="lg" className="max-h-[85vh] overflow-hidden p-0">
          <div className="border-b border-border/60 px-6 py-5 pr-14">
            <DialogHeader>
              <DialogTitle className="inline-flex items-center gap-2 text-left">
                <FileArchive className="h-5 w-5 text-primary" />
                {dialogTitle}
              </DialogTitle>
              <DialogDescription className="text-left">
                共 {items.length} 个资源。点击主按钮可直接前往下载，提取码和解压密码可单独复制。
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="max-h-[calc(85vh-92px)] overflow-y-auto px-6 py-5">
            <ul className="space-y-3">
              {items.map((d) => {
                return (
                  <li
                    key={d.id}
                    className="flex flex-wrap items-start gap-2 rounded-2xl border border-border/40 bg-card/85 p-4 backdrop-blur-sm sm:flex-nowrap sm:items-center"
                  >
                    <div className="min-w-0 flex-1 basis-full sm:basis-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="min-w-0 max-w-full truncate font-medium">
                          {d.label}
                        </span>
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-foreground/55">
                        {typeof d.clickCount === 'number' && d.clickCount > 0 && (
                          <span className="inline-flex items-center gap-0.5" title="累计下载点击数">
                            <Download className="h-3 w-3" />
                            {d.clickCount < 1000
                              ? d.clickCount
                              : d.clickCount < 1_000_000
                                ? `${(d.clickCount / 1000).toFixed(1).replace(/\.0$/, '')}k`
                                : `${(d.clickCount / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`}
                          </span>
                        )}
                        {d.note && <span className="line-clamp-1">{d.note}</span>}
                      </div>

                    </div>

                    {d.password && <CopyChip kind="extract" value={d.password} />}
                    {d.unzipPassword && <CopyChip kind="unzip" value={d.unzipPassword} />}

                    {isMagneticLink(d.url) ? (
                      <MagnetButton
                        url={d.url}
                        linkId={d.id}
                        size={d.size}
                        className="w-full justify-center sm:w-auto"
                      />
                    ) : (
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => recordDownloadClick(d.id)}
                        className="tappable inline-flex h-9 w-full shrink-0 items-center justify-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-card-soft transition hover:opacity-90 sm:w-auto"
                      >
                        <Download className="h-3.5 w-3.5" />
                        立即下载
                        {d.size && (
                          <span className="ml-0.5 text-[10px] text-primary-foreground/75">· {d.size}</span>
                        )}
                        <ExternalLink className="h-3 w-3 opacity-70" />
                      </a>
                    )}
                    <DownloadReportButton linkId={d.id} className="w-full justify-center sm:w-auto" />
                  </li>
                );
              })}
            </ul>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function CopyChip({ kind, value }: { kind: 'extract' | 'unzip'; value: string }) {
  const [copied, setCopied] = useState(false);
  const Icon = kind === 'extract' ? KeyRound : Lock;
  const labelText = kind === 'extract' ? '提取码' : '解压密码';

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${labelText}已复制：${value}`);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error('复制失败，请手动选中');
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      title={`点击复制${labelText}`}
      className={cn(
        'tappable inline-flex h-9 max-w-full shrink-0 items-center gap-1 rounded-full border px-2.5 text-[11px] transition sm:max-w-none',
        copied
          ? 'border-matcha-400/60 bg-matcha-50 text-matcha-700 dark:bg-matcha-900/20 dark:text-matcha-200'
          : 'border-border/60 bg-background/60 text-foreground/75 hover:border-primary/50 hover:bg-primary/5 hover:text-primary',
      )}
    >
      {copied ? <Check className="h-3 w-3" /> : <Icon className="h-3 w-3" />}
      <span className="text-foreground/55">{labelText}</span>
      <span className="min-w-0 truncate font-mono font-medium">{value}</span>
      {!copied && <Copy className="h-2.5 w-2.5 opacity-60" />}
    </button>
  );
}
