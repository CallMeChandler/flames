/**
 * PLACEHOLDER MARK, not final brand approval (see docs/DECISIONS.md).
 * An original six-point asterisk: one highlighter stroke per letter of the childhood game.
 */
export const MARK_COLORS = ["#ff9ec7", "#ffd84d", "#97e2b0", "#8fd0ff", "#c9b8ff", "#ffb27a"];

type Props = {
  size?: number;
  variant?: "color" | "mono";
  className?: string;
  title?: string;
};

export function Mark({ size = 32, variant = "color", className, title = "FLAMES" }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
      className={className}
    >
      {variant === "color" ? <circle cx="32" cy="32" r="32" fill="#141a3c" /> : null}
      {MARK_COLORS.map((c, i) => (
        <rect
          key={i}
          x="27.5"
          y="8"
          width="9"
          height="21"
          rx="4.5"
          transform={`rotate(${i * 60} 32 32)`}
          fill={variant === "color" ? c : "currentColor"}
        />
      ))}
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={`display inline-block text-[1.7rem] leading-none ${className ?? ""}`}>
      Flames
    </span>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2">
      <Mark size={size} title="" />
      <Wordmark />
    </span>
  );
}
