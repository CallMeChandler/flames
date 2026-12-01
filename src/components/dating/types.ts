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
export type LikeTarget =
  | { kind: "photo"; id: string; url: string }
  | { kind: "prompt"; id: string; question: string; answer: string };
