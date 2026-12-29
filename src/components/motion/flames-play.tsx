"use client";
import { motion } from "motion/react";
import { useMemo } from "react";
import { cn } from "@/components/ui/cn";
import { FLAMES, FLAMES_VERDICT, flamesTrace } from "@/lib/flames-game";

const LETTER_BG = [
  "bg-chart-mint",
  "bg-chart-pink",
  "bg-chart-orange",
  "bg-chart-yellow",
  "bg-chart-sky",
  "bg-chart-lilac",
];
const WRITE = 0.5;
const PAIR = 0.2;
const OUT = 0.3;

/** Seconds until the result is on the page. */
export function flamesDuration(a: string, b: string) {
  const t = flamesTrace(a, b);
  return WRITE + t.pairs.length * PAIR + 0.3 + t.eliminated.length * OUT + 0.15;
}

/**
 * Plays a round of FLAMES in pen: both names are written, shared letters are crossed out in
 * pairs, then the six letters are struck off until one is left standing.
 */
export function FlamesPlay({ a, b, className }: { a: string; b: string; className?: string }) {
  const t = useMemo(() => flamesTrace(a, b), [a, b]);
  const lettersAt = WRITE + t.pairs.length * PAIR + 0.3;
  const doneAt = lettersAt + t.eliminated.length * OUT + 0.15;
  const same = t.remaining === 0;
  return (
    <div className={cn("text-center", className)}>
      <div aria-hidden>
        <Name text={a} struck={t.pairs.map((p) => p.a)} />
        <Name text={b} struck={t.pairs.map((p) => p.b)} />
        <div className="mt-5 flex justify-center gap-1.5">
          {FLAMES.map((w, i) => {
            const out = t.eliminated.indexOf(w);
            const win = !same && t.result === w;
            const outAt = lettersAt + out * OUT;
            return (
              <motion.span
                key={w}
                className={cn(
                  "text-night display grid size-12 place-items-center rounded-[10px] text-[1.7rem]",
                  LETTER_BG[i],
                )}
                initial={{ opacity: 0, y: 14, rotate: -8 }}
                animate={
                  out >= 0
                    ? { opacity: [0, 1, 1, 0.38], y: 0, rotate: 0, scale: [1, 1, 1.12, 0.9] }
                    : win
                      ? { opacity: 1, y: [14, 0, 0, -8], rotate: 0, scale: [1, 1, 1, 1.35] }
                      : { opacity: 1, y: 0, rotate: 0 }
                }
                transition={
                  out >= 0
                    ? {
                        duration: outAt + 0.3,
                        times: [0, 0.2, outAt / (outAt + 0.3), 1],
                        y: { type: "spring", stiffness: 400, damping: 22, delay: i * 0.04 },
                        rotate: { type: "spring", stiffness: 400, damping: 16, delay: i * 0.04 },
                      }
                    : win
                      ? {
                          duration: doneAt + 0.35,
                          times: [0, 0.2, doneAt / (doneAt + 0.35), 1],
                          opacity: { duration: 0.2, delay: i * 0.04 },
                          rotate: { type: "spring", stiffness: 400, damping: 16, delay: i * 0.04 },
                        }
                      : { delay: i * 0.04 }
                }
              >
                <span
                  className={out >= 0 ? "strike" : undefined}
                  style={{ ["--strike-delay" as string]: `${outAt}s` }}
                >
                  {w[0]}
                </span>
              </motion.span>
            );
          })}
        </div>
      </div>
      <motion.p
        role="status"
        initial={{ opacity: 0, scale: 0.7, rotate: -4 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 420, damping: 16, delay: doneAt }}
        className="mt-6"
      >
        <span className="display block text-[3.4rem] leading-none">{same ? "Tie!" : t.result}</span>
        <span className="mt-2 block text-[15px]">
          {same ? "Every letter crossed out. The notebook gives up." : FLAMES_VERDICT[t.result]}
        </span>
      </motion.p>
    </div>
  );
}

function Name({ text, struck }: { text: string; struck: number[] }) {
  const size = Math.max(1.5, Math.min(3.1, 30 / Math.max(text.length, 8)));
  return (
    <p
      className="hand text-pen flex justify-center leading-[1.2] font-bold"
      style={{ fontSize: `${size}rem` }}
    >
      {[...text].map((ch, i) => {
        const order = struck.indexOf(i);
        return (
          <motion.span
            key={i}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: (i / Math.max(text.length, 1)) * WRITE * 0.8, duration: 0.05 }}
            className={cn("inline-block px-[0.06em] whitespace-pre", order >= 0 && "strike")}
            style={{ ["--strike-delay" as string]: `${WRITE + order * PAIR}s` }}
          >
            {ch}
          </motion.span>
        );
      })}
    </p>
  );
}
