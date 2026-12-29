"use client";
import { X } from "@phosphor-icons/react";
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
  footer,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** Actions that stay in view while the content scrolls. */
  footer?: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                className="sheet-scrim fixed inset-0 z-50"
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
                className="bg-bg shadow-lift ruled fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-[24px] sm:top-1/2 sm:bottom-auto sm:-translate-y-1/2 sm:rounded-[24px]"
                initial={{ y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 40, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
              >
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                  <div
                    className="bg-line-strong mx-auto mb-4 h-1.5 w-10 rounded-full sm:hidden"
                    aria-hidden
                  />
                  <Dialog.Title className="display pr-12 text-[1.8rem] leading-tight">
                    {title}
                  </Dialog.Title>
                  {description ? (
                    <Dialog.Description className="text-ink-2 mt-1 text-sm">
                      {description}
                    </Dialog.Description>
                  ) : (
                    <Dialog.Description className="sr-only">{title}</Dialog.Description>
                  )}
                  <div className="mt-5">{children}</div>
                </div>
                {footer ? (
                  <div className="bg-surface shadow-lift shrink-0 px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                    {footer}
                  </div>
                ) : null}
                <Dialog.Close
                  aria-label="Close"
                  className="tap hover:bg-surface-2 absolute top-4 right-4 z-10 grid place-items-center rounded-full"
                >
                  <X weight="bold" className="size-5" aria-hidden />
                </Dialog.Close>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        ) : null}
      </AnimatePresence>
    </Dialog.Root>
  );
}
