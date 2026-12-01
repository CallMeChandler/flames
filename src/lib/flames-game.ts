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
