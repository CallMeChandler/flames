/** Shared, client-safe domain vocabulary and limits. */

export const PHOTO_MIN = 3;
export const PHOTO_MAX = 6;
export const PROMPTS_REQUIRED = 3;
export const INTERESTS_MIN = 3;
export const INTERESTS_MAX = 12;
export const LIKE_COMMENT_MAX = 280;
export const PROMPT_ANSWER_MAX = 240;
export const MESSAGE_MAX = 2000;

/** Stickers you can stick on someone's photo or answer. The slug is stored with the like. */
export const STICKERS = ["wah", "same", "chai", "cute", "lol", "more", "legend", "vibe"] as const;
export type StickerSlug = (typeof STICKERS)[number];

/** Reasons an admin can pick when banning an account or email address. */
export const BAN_REASONS = [
  { value: "harassment", label: "Harassment or threats" },
  { value: "impersonation", label: "Fake profile or impersonation" },
  { value: "underage", label: "Under 18" },
  { value: "not_a_student", label: "Not a current student" },
  { value: "sexual_misconduct", label: "Sexual misconduct" },
  { value: "spam_scam", label: "Spam or scams" },
  { value: "ban_evasion", label: "Came back after a ban" },
  { value: "other", label: "Something else" },
] as const;

export const GENDERS = ["WOMAN", "MAN", "NONBINARY", "SELF_DESCRIBED"] as const;
export const GENDER_LABEL: Record<(typeof GENDERS)[number], string> = {
  WOMAN: "Woman",
  MAN: "Man",
  NONBINARY: "Non-binary",
  SELF_DESCRIBED: "Self-described",
};

export const MODES = ["SPARK", "CIRCLE", "HANGOUTS"] as const;
export type ModeKey = (typeof MODES)[number];
export const MODE_COPY: Record<ModeKey, { name: string; blurb: string }> = {
  SPARK: {
    name: "Spark",
    blurb: "Dating. Put a sticker on someone's page; you only match if they like you back.",
  },
  CIRCLE: {
    name: "Circle",
    blurb: "Find friends who share your interests. Strictly platonic, with no romantic likes.",
  },
  HANGOUTS: {
    name: "Hangouts",
    blurb: "Join or host small plans at campus spots.",
  },
};

export const INTENTIONS = [
  { value: "long_term", label: "Something long-term" },
  { value: "open", label: "Open to seeing where it goes" },
  { value: "casual", label: "Something casual" },
  { value: "unsure", label: "Still figuring it out" },
] as const;

export const LIFESTYLE_CATEGORIES = [
  "DRINKING",
  "SMOKING",
  "CANNABIS",
  "PARTYING",
  "FITNESS",
  "SLEEP",
] as const;
export type LifestyleKey = (typeof LIFESTYLE_CATEGORIES)[number];
export const PREFER_NOT = "prefer_not_to_say";

export const LIFESTYLE_OPTIONS: Record<
  LifestyleKey,
  { label: string; options: { value: string; label: string }[] }
> = {
  DRINKING: {
    label: "Drinking",
    options: [
      { value: "never", label: "Never" },
      { value: "socially", label: "Socially" },
      { value: "occasionally", label: "Occasionally" },
      { value: "frequently", label: "Frequently" },
      { value: PREFER_NOT, label: "Prefer not to say" },
    ],
  },
  SMOKING: {
    label: "Smoking",
    options: [
      { value: "never", label: "Never" },
      { value: "socially", label: "Socially" },
      { value: "occasionally", label: "Occasionally" },
      { value: "frequently", label: "Frequently" },
      { value: PREFER_NOT, label: "Prefer not to say" },
    ],
  },
  CANNABIS: {
    label: "Comfort around cannabis",
    options: [
      { value: "comfortable", label: "Comfortable around it" },
      { value: "not_comfortable", label: "Not comfortable around it" },
      { value: PREFER_NOT, label: "Prefer not to say" },
    ],
  },
  PARTYING: {
    label: "Going out",
    options: [
      { value: "rarely", label: "Rarely" },
      { value: "sometimes", label: "Sometimes" },
      { value: "often", label: "Often" },
      { value: PREFER_NOT, label: "Prefer not to say" },
    ],
  },
  FITNESS: {
    label: "Fitness",
    options: [
      { value: "rarely", label: "Rarely" },
      { value: "sometimes", label: "Sometimes" },
      { value: "regularly", label: "Regularly" },
      { value: PREFER_NOT, label: "Prefer not to say" },
    ],
  },
  SLEEP: {
    label: "Sleep schedule",
    options: [
      { value: "early_bird", label: "Early bird" },
      { value: "night_owl", label: "Night owl" },
      { value: "flexible", label: "Flexible" },
      { value: PREFER_NOT, label: "Prefer not to say" },
    ],
  },
};

/** Ordinal positions used for neutral similarity scoring (never for inference). */
export const LIFESTYLE_ORDINAL: Partial<Record<LifestyleKey, string[]>> = {
  DRINKING: ["never", "socially", "occasionally", "frequently"],
  SMOKING: ["never", "socially", "occasionally", "frequently"],
  PARTYING: ["rarely", "sometimes", "often"],
  FITNESS: ["rarely", "sometimes", "regularly"],
  CANNABIS: ["not_comfortable", "comfortable"],
  SLEEP: ["early_bird", "flexible", "night_owl"],
};

export const LIFESTYLE_VISIBILITY = [
  { value: "PRIVATE", label: "Only me", hint: "Not shown and not used for matching." },
  {
    value: "MATCH_ONLY",
    label: "Matches & friends",
    hint: "Shown only after you match or become friends.",
  },
  { value: "PUBLIC", label: "Everyone who can see my profile", hint: "Shown on your profile." },
] as const;

export const HANGOUT_CATEGORIES = [
  { value: "food", label: "Food & chai" },
  { value: "study", label: "Study session" },
  { value: "sports", label: "Sports & fitness" },
  { value: "music", label: "Music & jamming" },
  { value: "games", label: "Games" },
  { value: "walk", label: "Walk & talk" },
  { value: "creative", label: "Creative" },
  { value: "other", label: "Something else" },
] as const;

/** What someone who is free right now feels like doing. The notice is written from this. */
export const QUICK_PLANS = [
  {
    value: "break",
    label: "Take a break",
    title: "Taking a break",
    category: "other",
    art: "wave",
  },
  {
    value: "sutta",
    label: "Sutta break",
    title: "Sutta break",
    category: "other",
    art: "sutta",
  },
  { value: "chai", label: "Chai", title: "Chai break", category: "food", art: "chai" },
  { value: "food", label: "Get food", title: "Getting food", category: "food", art: "pizza" },
  { value: "walk", label: "Walk", title: "Going for a walk", category: "walk", art: "run" },
] as const;
export const QUICK_STARTS = [5, 10, 20, 30] as const;
export const QUICK_LASTS_MINUTES = 45;

export const REPORT_REASONS = [
  { value: "HARASSMENT", label: "Harassment or bullying" },
  { value: "IMPERSONATION", label: "Fake profile or impersonation" },
  { value: "SPAM", label: "Spam or scams" },
  { value: "NONCONSENSUAL_IMAGERY", label: "Sharing intimate images without consent" },
  { value: "EXPLOITATION", label: "Exploitation or threats" },
  { value: "SUBSTANCE_PROCUREMENT", label: "Buying or selling substances" },
  { value: "UNSAFE_MEETUP", label: "Unsafe meetup" },
  { value: "UNDERAGE", label: "May be under 18" },
  { value: "HATE", label: "Hate speech" },
  { value: "OTHER", label: "Something else" },
] as const;

export const ONBOARDING_STEPS = [
  "details",
  "modes",
  "photos",
  "verify",
  "prompts",
  "interests",
  "lifestyle",
  "preferences",
  "privacy",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
