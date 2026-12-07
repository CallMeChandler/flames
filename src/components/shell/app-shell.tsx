"use client";
import { useQuery } from "@tanstack/react-query";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { api } from "@/lib/client/api";
import { cn } from "@/components/ui/cn";
import { RealtimeBridge } from "./realtime";
import { RevealHost } from "@/components/motion/reveal";
import { OfflineBanner } from "./offline";

const ICONS = {
  discover: <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" strokeLinecap="round" />,
  hangouts: (
    <>
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  likes: (
    <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.4a4.3 4.3 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20Z" />
  ),
  chats: <path d="M4 5h16v11H9l-5 4V5Z" strokeLinejoin="round" />,
  me: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 20c1.2-3.5 4-5 7-5s5.8 1.5 7 5" strokeLinecap="round" />
    </>
  ),
};

type Tab = { href: string; label: string; icon: keyof typeof ICONS; badge?: number };

export function AppShell({
  children,
  modes,
  isStaff,
  demo,
}: {
  children: ReactNode;
  modes: string[];
  isStaff: boolean;
  demo: boolean;
}) {
  const path = usePathname();
  const notifications = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<{ unread: number }>("/api/notifications"),
    refetchInterval: 60_000,
  });
  const convos = useQuery({
    queryKey: ["conversations"],
    queryFn: () => api<{ items: { unread: number }[] }>("/api/conversations"),
    refetchInterval: 60_000,
  });
  const unreadChats = convos.data?.items.reduce((n, c) => n + (c.unread > 0 ? 1 : 0), 0) ?? 0;
  const tabs: Tab[] = [
    { href: "/discover", label: "Discover", icon: "discover" },
    ...(modes.includes("HANGOUTS")
      ? [{ href: "/hangouts", label: "Hangouts", icon: "hangouts" as const }]
      : []),
    { href: "/likes", label: modes.includes("SPARK") ? "Likes" : "Requests", icon: "likes" },
    { href: "/chats", label: "Chats", icon: "chats", badge: unreadChats },
    { href: "/me", label: "Profile", icon: "me" },
  ];
  const hideNav = /^\/chats\/[^/]+/.test(path);
  return (
    <div className="mx-auto min-h-dvh max-w-lg md:max-w-xl">
      <RealtimeBridge />
      <RevealHost />
      <OfflineBanner />
      <div className="pt-safe flex items-center justify-end gap-1 px-3 pt-2">
        {demo ? (
          <span className="bg-ink text-bg mr-auto ml-2 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase">
            Demo build
          </span>
        ) : null}
        {isStaff ? (
          <Link
            href="/admin"
            className="tap text-ink-2 hover:bg-surface-2 inline-flex items-center rounded-full px-3 text-sm font-medium"
          >
            Admin
          </Link>
        ) : null}
        <Link
          href="/notifications"
          aria-label={`Notifications${notifications.data?.unread ? `, ${notifications.data.unread} unread` : ""}`}
          className="tap hover:bg-surface-2 relative inline-flex items-center justify-center rounded-full"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden
          >
            <path
              d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 20a2 2 0 0 0 4 0"
              strokeLinejoin="round"
            />
          </svg>
          {notifications.data?.unread ? (
            <span
              className="bg-coral ring-bg absolute top-2 right-2 size-2.5 rounded-full ring-2"
              aria-hidden
            />
          ) : null}
        </Link>
      </div>
      <main id="main" className={cn(!hideNav && "pb-nav")}>
        {children}
      </main>
      {!hideNav ? (
        <nav
          aria-label="Primary"
          className="pb-safe fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg md:max-w-xl"
        >
          <div className="bg-surface/85 shadow-lift ring-line mx-3 mb-3 flex items-stretch justify-around rounded-[26px] p-1.5 ring-1 backdrop-blur-xl">
            {tabs.map((t) => {
              const active =
                path === t.href ||
                path.startsWith(`${t.href}/`) ||
                (t.href === "/likes" && path.startsWith("/crush"));
              return (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className="relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-[20px] text-[11px] font-semibold"
                >
                  {active ? (
                    <motion.span
                      layoutId="nav-pill"
                      className="bg-surface-2 absolute inset-0 rounded-[20px]"
                      transition={{ type: "spring", stiffness: 500, damping: 34 }}
                    >
                      <span className="bg-coral absolute bottom-1 left-1/2 h-1 w-4 -translate-x-1/2 rounded-full" />
                    </motion.span>
                  ) : null}
                  <motion.svg
                    key={active ? "on" : "off"}
                    viewBox="0 0 24 24"
                    className={cn(
                      "relative size-6 transition-colors",
                      active ? "text-coral-ink" : "text-ink-2",
                    )}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={active ? 2.2 : 1.8}
                    aria-hidden
                    initial={active ? { scale: 0.6, rotate: -18, y: 4 } : false}
                    animate={{ scale: 1, rotate: 0, y: 0 }}
                    transition={{ type: "spring", stiffness: 520, damping: 15 }}
                  >
                    {ICONS[t.icon]}
                  </motion.svg>
                  <span className={cn("relative", active ? "text-ink" : "text-ink-2")}>
                    {t.label}
                  </span>
                  {t.badge ? (
                    <span
                      className="bg-coral ring-surface absolute top-1.5 right-[calc(50%-18px)] size-2.5 rounded-full ring-2"
                      aria-label={`${t.badge} unread`}
                    />
                  ) : null}
                </Link>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
