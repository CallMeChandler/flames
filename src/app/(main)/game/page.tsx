"use client";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { FLAMES, flames } from "@/lib/flames-game";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/states";
import { cn } from "@/components/ui/cn";

export default function GamePage() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [res, setRes] = useState<ReturnType<typeof flames> | null>(null);
  return (
    <div>
      <PageHeader
        eyebrow="Just for fun"
        title="The FLAMES game"
        subtitle="The classic six-letter game. Purely entertainment — it runs on your phone, nothing is saved or sent, and it means absolutely nothing scientifically."
      />
      <form
        className="space-y-4 px-5"
        onSubmit={(e) => {
          e.preventDefault();
          setRes(flames(a, b));
        }}
      >
        <Field label="First name">
          {(p) => <Input {...p} value={a} onChange={(e) => setA(e.target.value)} maxLength={30} />}
        </Field>
        <Field label="Second name">
          {(p) => <Input {...p} value={b} onChange={(e) => setB(e.target.value)} maxLength={30} />}
        </Field>
        <Button type="submit" size="lg" block disabled={!a.trim() || !b.trim()}>
          Play
        </Button>
      </form>
      <div className="mt-8 flex justify-center gap-2 px-5" aria-hidden>
        {FLAMES.map((w) => {
          const out = res?.eliminated.includes(w);
          const win = res?.result === w;
          return (
            <motion.span
              key={w}
              animate={{ opacity: out ? 0.25 : 1, scale: win ? 1.25 : 1, y: win ? -6 : 0 }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 18,
                delay: res ? (out ? res.eliminated.indexOf(w) * 0.12 : 0.8) : 0,
              }}
              className={cn(
                "display grid size-12 place-items-center rounded-2xl text-2xl font-semibold",
                win ? "bg-coral-fill text-on-accent" : "bg-surface ring-line ring-1",
                out && "line-through",
              )}
            >
              {w[0]}
            </motion.span>
          );
        })}
      </div>
      <AnimatePresence>
        {res ? (
          <motion.p
            key={res.result + a + b}
            role="status"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9 }}
            className="display mt-6 px-5 text-center text-3xl font-semibold"
          >
            {res.remaining === 0 ? "Same letters — try different names!" : res.result}
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
