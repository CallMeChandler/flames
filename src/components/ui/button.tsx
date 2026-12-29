"use client";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { sizes, variants, type Size, type Variant } from "./button-class";
import { cn } from "./cn";

export { buttonClass } from "./button-class";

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
        "inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap transition-[transform,filter,background-color,opacity] duration-150 ease-out select-none active:scale-[0.96] active:-rotate-1 disabled:pointer-events-none disabled:opacity-50",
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
        tone === "raised" && "bg-surface shadow-soft",
        tone === "accent" && "bg-pen-fill text-on-accent",
        tone === "plain" && "hover:bg-surface-2",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
});
