export default function GlobalLoading() {
  return (
    <div className="grid min-h-screen place-items-center bg-background">
      <div className="flex items-center gap-3 text-foreground/60">
        <span className="h-2 w-2 animate-pulse rounded-full bg-primary" />
        <span className="h-2 w-2 animate-pulse rounded-full bg-accent [animation-delay:0.15s]" />
        <span className="h-2 w-2 animate-pulse rounded-full bg-secondary [animation-delay:0.3s]" />
      </div>
    </div>
  );
}
