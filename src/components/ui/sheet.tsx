"use client";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

/** Accessible bottom sheet (mobile) / centred dialog (desktop). Focus trap + return via Radix. */
export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  children,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              />
            </Dialog.Overlay>
            <Dialog.Content
              asChild
              forceMount
              aria-describedby={description ? undefined : undefined}
            >
              <motion.div
                className="pb-safe bg-bg shadow-lift fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[28px] p-6 sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-[28px]"
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              >
                <div
                  className="bg-line-strong mx-auto mb-4 h-1.5 w-10 rounded-full sm:hidden"
                  aria-hidden
                />
                <Dialog.Title className="display text-2xl font-semibold">{title}</Dialog.Title>
                {description ? (
                  <Dialog.Description className="text-ink-2 mt-1 text-sm">
                    {description}
                  </Dialog.Description>
                ) : (
                  <Dialog.Description className="sr-only">{title}</Dialog.Description>
                )}
                <div className="mt-5">{children}</div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
