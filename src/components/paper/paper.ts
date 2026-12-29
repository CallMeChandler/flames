/** Chart paper: every person (and every section) gets one of six colours. */
export const PAPERS = ["pink", "yellow", "sky", "mint", "orange", "lilac"] as const;
export type Paper = (typeof PAPERS)[number];

/** Full class names so Tailwind can see them. */
export const PAPER_BG: Record<Paper, string> = {
  pink: "bg-chart-pink",
  yellow: "bg-chart-yellow",
  sky: "bg-chart-sky",
  mint: "bg-chart-mint",
  orange: "bg-chart-orange",
  lilac: "bg-chart-lilac",
};

export function hash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The same person is always on the same colour of paper. */
export const paperFor = (seed: string): Paper => PAPERS[hash(seed) % PAPERS.length]!;

/** A small, stable tilt so a pile of paper looks placed by hand. */
export const tiltFor = (seed: string, max = 2): number =>
  Math.round((((hash(seed) >>> 5) % 100) / 50 - 1) * max * 10) / 10;

/** Font size at which the longest word still fits its `@container`, so display type never breaks mid-word. */
export function fitWords(text: string, maxRem: number) {
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length), 1);
  return `min(${maxRem}rem, ${(100 / (0.66 * longest)).toFixed(1)}cqw)`;
}
