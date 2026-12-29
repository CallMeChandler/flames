import type { StickerSlug } from "@/lib/validation/domain";

export type ProfileCard = {
  userId: string;
  displayName: string;
  age: number;
  pronouns: string | null;
  course: string | null;
  branch: string | null;
  graduationYear: number | null;
  photoVerified: boolean;
  photos: { id: string; url: string }[];
  prompts: { id: string; question: string; answer: string }[];
  interests: { slug: string; label: string }[];
  hotspots: { id: string; name: string }[];
  lifestyle: { category: string; label: string; value: string }[];
  isDemo: boolean;
};

/** What a sticker is stuck on: one photo or one answer. */
export type LikeTarget = { kind: "photo" | "prompt"; id: string };
export const targetKey = (t: LikeTarget) => `${t.kind}:${t.id}`;

/** A sticker with its centre in percent of whatever it's stuck on. */
export type Placed = { slug: StickerSlug; x: number; y: number };
