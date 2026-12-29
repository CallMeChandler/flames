"use client";
import { ArrowUUpLeft } from "@phosphor-icons/react";
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Button, IconButton } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Sticker, STICKER_META } from "@/components/paper/sticker";
import { LIKE_COMMENT_MAX, STICKERS, type StickerSlug } from "@/lib/validation/domain";
import type { LikeTarget, Placed } from "./types";

export type Draft = { target: LikeTarget; sticker: Placed };

/** Finds the photo or answer under a point, and where on it that point falls. */
function dropAt(x: number, y: number): { target: LikeTarget; x: number; y: number } | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const zone = el.closest<HTMLElement>("[data-drop]");
    if (!zone?.dataset.drop || zone.closest("[inert]")) continue;
    const [kind, id] = zone.dataset.drop.split(":") as ["photo" | "prompt", string];
    const r = zone.getBoundingClientRect();
    const pct = (v: number) => Math.min(90, Math.max(10, v * 100));
    return {
      target: { kind, id },
      x: pct((x - r.left) / r.width),
      y: pct((y - r.top) / r.height),
    };
  }
  return null;
}

/**
 * The sticker sheet. Pull a sticker off and drop it anywhere on the page, or tap one to put it
 * on the photo you're looking at. Once something is stuck, the tray becomes the note you send
 * with it. Tapping another sticker swaps it.
 */
export function StickerTray({
  draft,
  onOver,
  onDrop,
  onPick,
  onPeel,
  onSend,
  busy,
  name,
}: {
  draft: Draft | null;
  onOver: (key: string | null) => void;
  onDrop: (d: Draft) => void;
  /** Tapped (or chosen by keyboard) rather than dragged. */
  onPick: (slug: StickerSlug) => void;
  onPeel: () => void;
  onSend: (note: string) => void;
  busy: boolean;
  name: string;
}) {
  const reduce = useReducedMotion();
  const [held, setHeld] = useState<StickerSlug | null>(null);
  const [note, setNote] = useState("");
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const start = useRef<{ x: number; y: number; slug: StickerSlug; el: HTMLElement } | null>(null);
  const over = useRef<string | null>(null);
  const dragged = useRef(false);

  function down(e: ReactPointerEvent<HTMLButtonElement>, slug: StickerSlug) {
    if (e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, slug, el: e.currentTarget };
    dragged.current = false;
  }
  function move(e: ReactPointerEvent<HTMLButtonElement>) {
    const s = start.current;
    if (!s) return;
    if (!dragged.current) {
      const dx = Math.abs(e.clientX - s.x);
      const dy = Math.abs(e.clientY - s.y);
      if (Math.hypot(dx, dy) < 7) return;
      // On touch, a sideways move is scrolling the sheet, not peeling.
      if (e.pointerType === "touch" && dx > dy) return;
      dragged.current = true;
      s.el.setPointerCapture(e.pointerId);
      setHeld(s.slug);
      if ("vibrate" in navigator) navigator.vibrate(8);
    }
    // Sits a little above the finger so it can be seen.
    const lift = e.pointerType === "touch" ? 46 : 0;
    x.set(e.clientX);
    y.set(e.clientY - lift);
    const hit = dropAt(e.clientX, e.clientY - lift);
    const key = hit ? `${hit.target.kind}:${hit.target.id}` : null;
    if (key !== over.current) {
      over.current = key;
      onOver(key);
    }
  }
  function up(e: ReactPointerEvent<HTMLButtonElement>) {
    const s = start.current;
    start.current = null;
    if (!s || !dragged.current) return;
    const hit = e.type === "pointerup" ? dropAt(x.get(), y.get()) : null;
    over.current = null;
    onOver(null);
    if (hit) {
      setHeld(null);
      if ("vibrate" in navigator) navigator.vibrate([12, 30, 18]);
      onDrop({ target: hit.target, sticker: { slug: s.slug, x: hit.x, y: hit.y } });
      return;
    }
    // Missed: it flies back to where it was peeled from.
    const r = s.el.getBoundingClientRect();
    const t = reduce
      ? { duration: 0 }
      : { type: "spring" as const, stiffness: 380, damping: 32, restDelta: 1 };
    void Promise.all([
      animate(x, r.left + r.width / 2, t),
      animate(y, r.top + r.height / 2, t),
    ]).then(() => setHeld(null));
  }

  const row = (
    <ul className="-mx-1 flex scrollbar-none gap-1 overflow-x-auto px-1 pt-2 pb-1">
      {STICKERS.map((slug) => (
        <li key={slug} className="shrink-0">
          <button
            type="button"
            aria-label={`${STICKER_META[slug].word} sticker`}
            aria-pressed={draft?.sticker.slug === slug}
            onPointerDown={(e) => down(e, slug)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onClick={() => {
              if (dragged.current) {
                dragged.current = false;
                return;
              }
              onPick(slug);
            }}
            // Sideways movement scrolls the sheet; pulling upwards peels the sticker off.
            className={cn(
              "grid h-[74px] w-[70px] touch-pan-x place-items-center rounded-xl transition-transform duration-150 hover:-translate-y-1.5 hover:rotate-3 active:scale-110",
              held === slug && "opacity-25",
              draft?.sticker.slug === slug && "bg-surface-2",
            )}
          >
            <Sticker slug={slug} size={46} />
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <div className="min-w-0 flex-1">
        {row}
        <AnimatePresence initial={false}>
          {draft ? (
            <motion.form
              key="note"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10, transition: { duration: 0.12 } }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="mt-1 space-y-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                onSend(note.trim());
              }}
            >
              <label className="sr-only" htmlFor="sticker-note">
                Note
              </label>
              <textarea
                id="sticker-note"
                rows={2}
                value={note}
                maxLength={LIKE_COMMENT_MAX}
                onChange={(e) => setNote(e.target.value)}
                placeholder={`Write ${name} a note, if you like`}
                className="hand bg-bg text-pen placeholder:text-ink-3 focus:ring-pen w-full resize-none rounded-xl px-4 py-2.5 text-xl leading-snug font-bold ring-1 ring-transparent focus:ring-2 focus:outline-none"
              />
              <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={onPeel}>
                  Peel it off
                </Button>
                <Button type="submit" loading={busy} className="flex-1">
                  Send to {name}
                </Button>
              </div>
            </motion.form>
          ) : null}
        </AnimatePresence>
      </div>
      {held
        ? createPortal(
            <motion.div
              aria-hidden
              className="pointer-events-none fixed top-0 left-0 z-[80]"
              style={{ x, y }}
            >
              <motion.div
                className="-translate-x-1/2 -translate-y-1/2"
                initial={{ scale: 0.75, rotate: -10 }}
                animate={{ scale: 1.2, rotate: 5 }}
                transition={{ type: "spring", stiffness: 500, damping: 20 }}
              >
                <Sticker slug={held} size={64} />
              </motion.div>
            </motion.div>,
            document.body,
          )
        : null}
    </>
  );
}

/** The folded corner: tap it, or pull it to the left, to turn the page. */
export function PageCorner({
  label,
  onTurn,
  onPull,
  onRelease,
}: {
  label: string;
  onTurn: () => void;
  onPull: (progress: number) => void;
  onRelease: (progress: number, velocity: number) => void;
}) {
  const pulled = useRef(false);
  return (
    <motion.button
      type="button"
      aria-label={label}
      title="Turn the page"
      onClick={() => {
        if (pulled.current) pulled.current = false;
        else onTurn();
      }}
      onPanStart={() => (pulled.current = true)}
      onPan={(_, i) => onPull(Math.min(0.96, Math.max(0, -i.offset.x / 260)))}
      onPanEnd={(_, i) => {
        onRelease(Math.max(0, -i.offset.x / 260), -i.velocity.x / 260);
        // A click follows a mouse pan; let it be swallowed, then reset for keyboards.
        setTimeout(() => (pulled.current = false), 0);
      }}
      whileHover={{ scale: 1.06 }}
      whileTap={{ scale: 0.95 }}
      className="on-paper relative size-[76px] shrink-0 cursor-grab touch-none self-end active:cursor-grabbing"
    >
      <svg viewBox="0 0 76 76" className="size-full" aria-hidden>
        <path
          d="M12 0H64a12 12 0 0 1 12 12V36L36 76H12A12 12 0 0 1 0 64V12A12 12 0 0 1 12 0Z"
          fill="#ffd84d"
        />
        <path d="M76 36 36 76V50a14 14 0 0 1 14-14Z" fill="#141a3c" />
      </svg>
      <span className="text-night absolute top-2.5 left-3 text-left text-[13px] leading-[1.15] font-semibold">
        Next
        <br />
        page
      </span>
    </motion.button>
  );
}

export function FlipBack({ onClick, name }: { onClick: () => void; name: string }) {
  return (
    <IconButton label={`Go back to ${name}`} tone="raised" onClick={onClick}>
      <ArrowUUpLeft size={22} weight="bold" aria-hidden />
    </IconButton>
  );
}
