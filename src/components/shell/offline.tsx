"use client";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

export function OfflineBanner() {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  if (online) return null;
  return (
    <div
      role="status"
      className="pt-safe bg-ink text-bg sticky top-0 z-50 px-4 py-2 text-center text-sm font-medium"
    >
      You&apos;re offline. Messages won&apos;t send until you reconnect.
    </div>
  );
}
