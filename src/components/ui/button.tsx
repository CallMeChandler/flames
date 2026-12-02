"use client";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "ink" | "circle" | "hangout";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary:
    "bg-coral-fill text-on-accent shadow-[0_6px_20px_-8px_var(--coral)] hover:brightness-[1.05] active:brightness-95",
  ink: "bg-ink text-bg hover:opacity-90",
  secondary: "bg-surface text-ink ring-1 ring-line-strong hover:bg-surface-2",
  ghost: "text-ink hover:bg-surface-2",
  danger: "bg-surface text-danger-ink ring-1 ring-line-strong hover:bg-surface-2",
  circle: "bg-violet-ink text-white hover:brightness-110 dark:text-[#151116] dark:bg-violet",
  hangout: "bg-amber-ink text-white hover:brightness-110 dark:text-[#151116] dark:bg-amber",
};
const sizes: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm rounded-xl gap-1.5",
  md: "h-11 px-5 text-[15px] rounded-2xl gap-2",
  lg: "h-14 px-6 text-base rounded-[20px] gap-2.5",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  block?: boolean;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, block, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex items-center justify-center font-medium whitespace-nowrap transition-[transform,filter,background-color,opacity] duration-150 ease-out select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
});

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent",
        className,
      )}
    />
  );
}

export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: "plain" | "raised" | "accent" }
>(function IconButton({ label, tone = "plain", className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      aria-label={label}
      title={label}
      className={cn(
        "tap inline-flex items-center justify-center rounded-full transition-transform duration-150 active:scale-90 disabled:opacity-40",
        tone === "raised" && "bg-surface shadow-soft ring-line ring-1",
        tone === "accent" && "bg-coral-fill text-on-accent shadow-[0_8px_24px_-8px_var(--coral)]",
        tone === "plain" && "hover:bg-surface-2",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
