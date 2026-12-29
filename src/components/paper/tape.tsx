import { cn } from "@/components/ui/cn";

/** A strip of clear tape. Position it with classes from the parent. */
export function Tape({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute z-[8] h-6 w-20 bg-white/55 shadow-[0_1px_2px_rgb(20_26_60/0.18)] backdrop-blur-[1.5px]",
        "[clip-path:polygon(0_0,4%_12%,0_25%,4%_38%,0_50%,4%_62%,0_75%,4%_88%,0_100%,100%_100%,96%_88%,100%_75%,96%_62%,100%_50%,96%_38%,100%_25%,96%_12%,100%_0)]",
        className,
      )}
    />
  );
}
