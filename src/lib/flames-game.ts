/**
 * The childhood FLAMES game — entertainment only, computed entirely on the device with names
 * the person types. Nothing is sent to the server and it says nothing about real compatibility.
 */
export const FLAMES = ["Friends", "Love", "Affection", "Marriage", "Enemies", "Siblings"] as const;

export function flames(
  a: string,
  b: string,
): { remaining: number; result: (typeof FLAMES)[number]; eliminated: string[] } {
  const x = [...a.toLowerCase().replace(/[^a-z]/g, "")];
  const y = [...b.toLowerCase().replace(/[^a-z]/g, "")];
  for (let i = 0; i < x.length; i++) {
    const j = y.indexOf(x[i]!);
    if (j >= 0) {
      x.splice(i, 1);
      y.splice(j, 1);
      i--;
    }
  }
  const remaining = x.length + y.length;
  const letters: string[] = [...FLAMES];
  const eliminated: string[] = [];
  let idx = 0;
  while (letters.length > 1 && remaining > 0) {
    idx = (idx + remaining - 1) % letters.length;
    eliminated.push(letters.splice(idx, 1)[0]!);
  }
  return { remaining, result: (letters[0] ?? "Friends") as (typeof FLAMES)[number], eliminated };
}

/** Every step of a round, in order, so the game can be played out on screen. */
export function flamesTrace(a: string, b: string) {
  const clean = (n: string) =>
    [...n].map((ch, i) => ({ ch, i })).filter((x) => /[a-z]/i.test(x.ch));
  const left = clean(b);
  // Same rule as `flames`: each letter in the first name crosses out one match in the second.
  const pairs: { a: number; b: number }[] = [];
  for (const x of clean(a)) {
    const j = left.findIndex((y) => y.ch.toLowerCase() === x.ch.toLowerCase());
    if (j >= 0) pairs.push({ a: x.i, b: left.splice(j, 1)[0]!.i });
  }
  return { ...flames(a, b), pairs };
}

/** What the page says about each result. It's a game, and the copy treats it like one. */
export const FLAMES_VERDICT: Record<(typeof FLAMES)[number], string> = {
  Friends: "A good place to start.",
  Love: "The notebook has spoken.",
  Affection: "Somebody is blushing.",
  Marriage: "Maybe get chai first.",
  Enemies: "Go on, prove it wrong.",
  Siblings: "Let's all ignore the notebook.",
};
