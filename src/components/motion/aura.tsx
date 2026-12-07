import { cn } from "@/components/ui/cn";

/** Brand-palette pairs. Each profile gets one, picked deterministically from its id. */
const AURAS: [string, string, string][] = [
  ["#FF416C", "#FFB76B", "#A78BFA"],
  ["#A78BFA", "#FF7255", "#FFAD66"],
  ["#FF7255", "#A78BFA", "#FF416C"],
  ["#FFAD66", "#FF416C", "#A78BFA"],
  ["#FFB76B", "#A78BFA", "#FF7255"],
];

export function auraFor(seed: string) {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return AURAS[h % AURAS.length]!;
}

/**
 * A soft, slowly drifting colour field behind a profile: three radial gradients moved with
 * transforms only (no blur filters), so it stays cheap on phones. Paused for reduced motion.
 */
export function Aura({
  seed,
  className,
  intensity = 0.55,
}: {
  seed: string;
  className?: string;
  intensity?: number;
}) {
  const [a, b, c] = auraFor(seed);
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{ opacity: intensity }}
    >
      <span
        className="aura-blob"
        style={{
          background: `radial-gradient(closest-side, ${a}, transparent)`,
          top: "-20%",
          left: "-25%",
        }}
      />
      <span
        className="aura-blob [animation-delay:-6s]"
        style={{
          background: `radial-gradient(closest-side, ${b}, transparent)`,
          top: "10%",
          right: "-30%",
        }}
      />
      <span
        className="aura-blob [animation-delay:-12s]"
        style={{
          background: `radial-gradient(closest-side, ${c}, transparent)`,
          bottom: "-30%",
          left: "10%",
        }}
      />
    </div>
  );
}
