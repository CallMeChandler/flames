import { cn } from "./cn";

export type Variant = "primary" | "secondary" | "ghost" | "danger" | "ink" | "circle" | "hangout";
export type Size = "sm" | "md" | "lg";

export const variants: Record<Variant, string> = {
  primary: "bg-pen-fill text-on-accent hover:brightness-110",
  ink: "bg-ink text-bg hover:opacity-90",
  secondary: "bg-surface text-ink ring-1 ring-line-strong hover:bg-surface-2",
  ghost: "text-ink hover:bg-surface-2",
  danger: "bg-surface text-danger-ink ring-1 ring-line-strong hover:bg-surface-2",
  circle: "bg-chart-lilac text-night hover:brightness-105",
  hangout: "bg-chart-yellow text-night hover:brightness-105",
};
export const sizes: Record<Size, string> = {
  sm: "h-10 px-4 text-sm gap-1.5",
  md: "h-12 px-5 text-[15px] gap-2",
  lg: "h-14 px-7 text-base gap-2.5",
};

/** The same looks for links, so nothing re-types button classes by hand. */
export const buttonClass = (variant: Variant = "primary", size: Size = "md", extra?: string) =>
  cn(
    "inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap transition-[transform,filter,background-color,opacity] duration-150 ease-out select-none active:scale-[0.96]",
    variants[variant],
    sizes[size],
    extra,
  );
