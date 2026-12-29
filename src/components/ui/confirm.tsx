"use client";
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Sheet } from "./sheet";

type Ask = { title: string; body?: string; action: string; danger?: boolean };
const Ctx = createContext<(a: Ask) => Promise<boolean>>(async () => false);

/** Asks before something that's hard to undo. Resolves false when dismissed in any way. */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [open, setOpen] = useState(false);
  const resolver = useRef<(v: boolean) => void>(() => {});
  const confirm = useCallback((a: Ask) => {
    setAsk(a);
    setOpen(true);
    return new Promise<boolean>((resolve) => (resolver.current = resolve));
  }, []);
  const settle = (v: boolean) => {
    setOpen(false);
    resolver.current(v);
  };
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Sheet
        open={open}
        onOpenChange={(o) => !o && settle(false)}
        title={ask?.title ?? ""}
        description={ask?.body}
      >
        <div className="grid grid-cols-2 gap-3">
          <Button variant="secondary" onClick={() => settle(false)}>
            Go back
          </Button>
          <Button
            className={ask?.danger ? "bg-[#bd1230] text-white" : undefined}
            onClick={() => settle(true)}
          >
            {ask?.action}
          </Button>
        </div>
      </Sheet>
    </Ctx.Provider>
  );
}

export const useConfirm = () => useContext(Ctx);
