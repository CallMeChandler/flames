/**
 * PLACEHOLDER MARK — not final brand approval (see docs/DECISIONS.md).
 * An original six-point asterisk: six rounded "letter slots" for F·L·A·M·E·S radiating from a
 * shared centre — the childhood game, not a flame.
 */
type Props = {
  size?: number;
  variant?: "color" | "mono" | "inverse";
  className?: string;
  title?: string;
};

const COLORS = ["#FF416C", "#FF7255", "#FFB76B", "#FF416C", "#FF7255", "#FFB76B"];

export function Mark({ size = 32, variant = "color", className, title = "FLAMES" }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      className={className}
    >
      <title>{title}</title>
      {COLORS.map((c, i) => (
        <rect
          key={i}
          x="28"
          y="4"
          width="8"
          height="26"
          rx="4"
          transform={`rotate(${i * 60} 32 32)`}
          fill={variant === "color" ? c : variant === "inverse" ? "#FFF4EB" : "currentColor"}
          opacity={variant === "color" ? 1 : 1 - i * 0.08}
        />
      ))}
      <circle
        cx="32"
        cy="32"
        r="5"
        fill={variant === "color" ? "#151116" : variant === "inverse" ? "#151116" : "currentColor"}
      />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      className={`display inline-flex items-baseline text-[1.6rem] leading-none font-semibold ${className ?? ""}`}
    >
      flames<span className="text-coral">.</span>
    </span>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={size} />
      <Wordmark />
    </span>
  );
}
