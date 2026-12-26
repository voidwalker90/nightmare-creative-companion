import { cn } from "@/lib/utils";

export function NightmareMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={cn("size-9", className)} viewBox="0 0 48 48" fill="none">
      <path d="M24 3 42 13.5v21L24 45 6 34.5v-21L24 3Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M24 8 37 15.5v15L24 38 11 30.5v-15L24 8Z" fill="currentColor" fillOpacity=".08" stroke="currentColor" strokeOpacity=".45" />
      <path d="M13.5 24c3.2-7.2 7.1-7.2 10.5 0s7.3 7.2 10.5 0c-3.2 7.2-7.1 7.2-10.5 0s-7.3-7.2-10.5 0Z" fill="currentColor" />
      <path d="M24 3v5M42 13.5l-4.3 2.4M42 34.5l-4.3-2.4M24 45v-5M6 34.5l4.3-2.4M6 13.5l4.3 2.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function BrandLockup({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <NightmareMark className="size-10 shrink-0 text-primary" />
      {!compact && (
        <div className="min-w-0">
          <div className="font-display text-sm font-bold tracking-[0.18em] text-foreground">NIGHTMARE <span className="text-primary">∞</span></div>
          <div className="mt-0.5 text-[10px] uppercase tracking-[0.28em] text-muted-foreground">Neural intelligence</div>
        </div>
      )}
    </div>
  );
}
