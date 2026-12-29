"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FlamesPlay } from "./flames-play";

/** The playable game: two names on a ruled sheet. Runs on the device; nothing is sent. */
export function FlamesGame() {
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [round, setRound] = useState<{ a: string; b: string; n: number } | null>(null);
  const line =
    "hand text-pen placeholder:text-ink-3 border-line-strong focus:border-pen w-full border-b-2 bg-transparent pt-1 text-center text-[2rem] leading-tight font-bold focus:outline-none";
  return (
    <div className="on-paper shadow-lift bg-surface ruled rounded-[8px] px-5 pt-7 pb-6">
      {round ? (
        <div>
          <FlamesPlay key={round.n} a={round.a} b={round.b} />
          <div className="mt-6 grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setRound(null);
                setA("");
                setB("");
              }}
            >
              New names
            </Button>
            <Button onClick={() => setRound({ ...round, n: round.n + 1 })}>Play it again</Button>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (a.trim() && b.trim()) setRound({ a: a.trim(), b: b.trim(), n: 1 });
          }}
        >
          <label className="block">
            <span className="text-ink-2 block text-center text-sm font-medium">First name</span>
            <input
              className={line}
              value={a}
              maxLength={20}
              autoComplete="off"
              onChange={(e) => setA(e.target.value)}
              placeholder="Yours"
            />
          </label>
          <label className="mt-5 block">
            <span className="text-ink-2 block text-center text-sm font-medium">Second name</span>
            <input
              className={line}
              value={b}
              maxLength={20}
              autoComplete="off"
              onChange={(e) => setB(e.target.value)}
              placeholder="Theirs"
            />
          </label>
          <Button type="submit" size="lg" block className="mt-7" disabled={!a.trim() || !b.trim()}>
            Play FLAMES
          </Button>
        </form>
      )}
    </div>
  );
}
