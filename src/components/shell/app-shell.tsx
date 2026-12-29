"use client";
import {
  Bell,
  BookOpenText,
  ChatCircleDots,
  EnvelopeSimple,
  PushPin,
  UserCircle,
  type Icon,
} from "@phosphor-icons/react";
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

type Tab = { href: string; label: string; icon: Icon; color: string; badge?: number };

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
    { href: "/discover", label: "Discover", icon: BookOpenText, color: "bg-chart-pink" },
    ...(modes.includes("HANGOUTS")
      ? [{ href: "/hangouts", label: "Hangouts", icon: PushPin, color: "bg-chart-yellow" }]
      : []),
    {
      href: "/likes",
      label: modes.includes("SPARK") ? "Likes" : "Requests",
      icon: EnvelopeSimple,
      color: "bg-chart-orange",
    },
    {
      href: "/chats",
      label: "Chats",
      icon: ChatCircleDots,
      color: "bg-chart-sky",
      badge: unreadChats,
    },
    { href: "/me", label: "Profile", icon: UserCircle, color: "bg-chart-mint" },
  ];
  const hideNav = /^\/chats\/[^/]+/.test(path);
  return (
    <div className="mx-auto min-h-dvh max-w-lg md:max-w-xl">
      <RealtimeBridge />
      <RevealHost />
      <OfflineBanner />
      <div className="pt-safe flex items-center justify-end gap-1 px-3 pt-2">
        {demo ? (
          <span className="bg-ink text-bg mr-auto ml-2 rounded-full px-2.5 py-1 text-[11px] font-semibold">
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
          <Bell size={24} weight={notifications.data?.unread ? "fill" : "regular"} aria-hidden />
          {notifications.data?.unread ? (
            <span
              className="bg-marker ring-bg absolute top-2 right-2 size-2.5 rounded-full ring-2"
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
          className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg overflow-x-clip md:max-w-xl"
        >
          {/* Index tabs along the bottom edge of the notebook. The open section stands up. */}
          <div className="flex items-end px-1.5">
            {tabs.map((t) => {
              const active =
                path === t.href ||
                path.startsWith(`${t.href}/`) ||
                (t.href === "/likes" && path.startsWith("/crush"));
              const TabIcon = t.icon;
              return (
                <motion.div
                  key={t.href}
                  className="relative min-w-0 flex-1"
                  initial={false}
                  animate={{ y: active ? 0 : 12 }}
                  whileTap={{ y: 4 }}
                  transition={{ type: "spring", stiffness: 520, damping: 26 }}
                  style={{ zIndex: active ? 2 : 1 }}
                >
                  <Link
                    href={t.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "text-night relative flex min-h-[72px] flex-col items-center gap-0.5 rounded-t-[16px] px-0.5 pt-2.5 pb-[calc(20px+env(safe-area-inset-bottom))] text-[11px] font-semibold shadow-[0_-2px_10px_-4px_rgb(20_26_60/0.4)] outline-offset-[-4px]",
                      t.color,
                    )}
                  >
                    <TabIcon size={24} weight={active ? "fill" : "regular"} aria-hidden />
                    <span>{t.label}</span>
                    {t.badge ? (
                      <span
                        className="absolute top-1.5 left-[calc(50%+6px)] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#bd1230] px-1 text-[10px] font-bold text-white"
                        aria-label={`${t.badge} unread`}
                      >
                        {t.badge}
                      </span>
                    ) : null}
                  </Link>
                </motion.div>
              );
            })}
          </div>
        </nav>
      ) : null}
    </div>
  );
}
