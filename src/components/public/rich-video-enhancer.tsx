'use client';

import { useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { VideoPlayer } from '@/components/public/video-player';

function pickVideoSource(video: HTMLVideoElement): string {
  const direct = video.getAttribute('src')?.trim();
  if (direct) return direct;
  const source = video.querySelector('source[src]')?.getAttribute('src')?.trim();
  return source || '';
}

export function RichVideoEnhancer({ rootId }: { rootId: string }) {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root) return;

    const mounted: Root[] = [];
    const videos = Array.from(root.querySelectorAll('video'));
    for (const video of videos) {
      if (video.dataset.shioriEnhanced === '1') continue;
      const src = pickVideoSource(video);
      if (!src) continue;

      video.dataset.shioriEnhanced = '1';
      video.style.display = 'none';

      const mount = document.createElement('div');
      mount.className = 'my-4';
      video.insertAdjacentElement('afterend', mount);

      const playerRoot = createRoot(mount);
      playerRoot.render(
        <VideoPlayer
          src={src}
          poster={video.getAttribute('poster') ?? undefined}
          title={video.getAttribute('title') ?? undefined}
          autoPlay={video.hasAttribute('autoplay')}
          muted={video.hasAttribute('muted')}
          loop={video.hasAttribute('loop')}
        />,
      );
      mounted.push(playerRoot);
    }

    return () => {
      for (const playerRoot of mounted) playerRoot.unmount();
    };
  }, [rootId]);

  return null;
}