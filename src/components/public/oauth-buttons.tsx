'use client';

import { Gamepad2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Steam is the only external identity provider supported by this Worker app. */
export function OAuthButtons({ steamEnabled, redirect }: { steamEnabled: boolean; redirect: string }) {
  if (!steamEnabled) return null;

  const href = `/api/auth/oauth/steam/start?redirect=${encodeURIComponent(redirect)}`;
  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-border/60" /></div>
        <div className="relative flex justify-center text-[11px] uppercase tracking-[0.16em]">
          <span className="bg-card px-3 text-foreground/45">或</span>
        </div>
      </div>
      <Button asChild type="button" variant="outline" className="w-full">
        <a href={href}>
          <Gamepad2 className="mr-2 h-4 w-4" />
          使用 Steam 登录
        </a>
      </Button>
    </div>
  );
}
