import { cn } from "@/components/ui/cn";
import type { StickerSlug } from "@/lib/validation/domain";

/** Art: Microsoft Fluent Emoji (MIT), see THIRD_PARTY_NOTICES.md. Words are set in Shrikhand. */
export const STICKER_META: Record<StickerSlug, { word: string; color: string; tilt: number }> = {
  wah: { word: "Wah!", color: "#d3193a", tilt: -7 },
  same: { word: "Same!", color: "#2a35d8", tilt: 5 },
  chai: { word: "Chai?", color: "#8a3a10", tilt: -4 },
  cute: { word: "Cute", color: "#c2186b", tilt: 6 },
  lol: { word: "LOL", color: "#141a3c", tilt: -8 },
  more: { word: "Tell me", color: "#2a35d8", tilt: 4 },
  legend: { word: "Legend", color: "#8a5200", tilt: -5 },
  vibe: { word: "Vibes", color: "#4d34bd", tilt: 7 },
};

/** One die-cut sticker. `size` is the width of the picture; the word hangs below it. */
export function Sticker({
  slug,
  size = 56,
  className,
}: {
  slug: StickerSlug;
  size?: number;
  className?: string;
}) {
  const m = STICKER_META[slug];
  return (
    <span
      aria-hidden
      className={cn("die-cut inline-flex flex-col items-center select-none", className)}
      style={{ rotate: `${m.tilt}deg` }}
    >
      <img
        src={`/stickers/${slug}.svg`}
        alt=""
        width={size}
        height={size}
        draggable={false}
        className="pointer-events-none"
      />
      <span
        className="display -mt-[0.32em] leading-none whitespace-nowrap"
        style={{
          fontSize: size * 0.36,
          color: m.color,
          WebkitTextStroke: `${Math.max(3, size * 0.07)}px #fff`,
          paintOrder: "stroke fill",
        }}
      >
        {m.word}
      </span>
    </span>
  );
}

/** Small picture from the same set, for places that would otherwise need an emoji. */
export function Art({
  name,
  size = 24,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <img
      src={`/stickers/${name}.svg`}
      alt=""
      width={size}
      height={size}
      draggable={false}
      className={cn("pointer-events-none inline-block shrink-0", className)}
    />
  );
}
