"use client";
import type { ReactNode } from "react";
import { WarningCircle, WifiSlash } from "@phosphor-icons/react";
import { Art } from "@/components/paper/sticker";
import { Button } from "./button";
import { cn } from "./cn";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("skeleton rounded-2xl", className)} />;
}

export function LoadingList({ rows = 4, label = "Loading" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="bg-surface shadow-soft rounded-paper flex items-center gap-3 p-3">
          <Skeleton className="size-14 shrink-0 rounded-2xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  body,
  action,
  art,
}: {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  art?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="mb-5 -rotate-6">{art ?? <Art name="books" size={72} />}</div>
      <h2 className="display text-2xl">{title}</h2>
      {body ? <p className="text-ink-2 mt-2 max-w-xs text-[15px]">{body}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong.";
  const offline = (error as { code?: string })?.code === "OFFLINE";
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <span className="text-ink-2 mb-4" aria-hidden>
        {offline ? (
          <WifiSlash size={44} weight="duotone" />
        ) : (
          <WarningCircle size={44} weight="duotone" />
        )}
      </span>
      <h2 className="display text-2xl">{offline ? "You're offline" : "This page didn't load"}</h2>
      <p className="text-ink-2 mt-1 max-w-xs text-sm">{msg}</p>
      {onRetry ? (
        <Button variant="secondary" className="mt-5" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
}) {
  return (
    <header className="px-5 pt-4 pb-5">
      <div className="flex items-center justify-between gap-4">
        <h1 className="display min-w-0 text-[2.5rem] leading-[1.02]">{title}</h1>
        {right ? <div className="shrink-0">{right}</div> : null}
      </div>
      {subtitle ? <p className="text-ink-2 mt-2 max-w-md text-[15px]">{subtitle}</p> : null}
    </header>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("bg-surface shadow-soft rounded-paper p-5", className)}>{children}</div>
  );
}
