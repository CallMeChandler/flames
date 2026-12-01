"use client";
import type { ReactNode } from "react";
import { Mark } from "@/components/brand/mark";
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
        <div
          key={i}
          className="bg-surface ring-line flex items-center gap-3 rounded-[22px] p-3 ring-1"
        >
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
      <div className="mb-5 opacity-90">{art ?? <Mark size={56} />}</div>
      <h2 className="display text-2xl font-semibold">{title}</h2>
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
      <div
        className="bg-surface-2 mb-4 grid size-14 place-items-center rounded-2xl text-2xl"
        aria-hidden
      >
        {offline ? "⌁" : "!"}
      </div>
      <h2 className="text-lg font-semibold">{offline ? "You're offline" : "That didn't load"}</h2>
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
  eyebrow,
}: {
  title: string;
  subtitle?: ReactNode;
  right?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="flex items-end justify-between gap-4 px-5 pt-6 pb-4">
      <div className="min-w-0">
        {eyebrow ? (
          <div className="text-ink-3 mb-1 text-xs font-semibold tracking-[0.14em] uppercase">
            {eyebrow}
          </div>
        ) : null}
        <h1 className="display text-[2rem] leading-[1.05] font-semibold">{title}</h1>
        {subtitle ? <p className="text-ink-2 mt-1.5 text-[15px]">{subtitle}</p> : null}
      </div>
      {right ? <div className="shrink-0">{right}</div> : null}
    </header>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("bg-surface shadow-soft ring-line rounded-[22px] p-5 ring-1", className)}>
      {children}
    </div>
  );
}
