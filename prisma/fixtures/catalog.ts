/** Curated catalog content. Hotspots here are FICTIONAL DEMO PLACEHOLDERS, not real campus places. */
export const PROMPTS = [
  ["campus-perfect-day", "My perfect day on campus looks like", "campus"],
  ["green-flag", "A green flag I look for", "values"],
  ["unpopular-opinion", "My most unpopular opinion", "fun"],
  ["chai-or-coffee", "Chai or coffee, and I will defend it because", "fun"],
  ["learning", "Something I'm learning right now", "growth"],
  ["late-night", "The best 2 a.m. conversation topic", "fun"],
  ["weekend", "A weekend well spent means", "lifestyle"],
  ["pitch", "Pitch me a plan for our first hangout", "dating"],
  ["comfort-show", "My comfort show / movie", "fun"],
  ["proud-of", "Something small I'm proud of", "values"],
  ["dont-get", "I'll never understand people who", "fun"],
  ["superpower", "My low-key superpower", "fun"],
  ["fest", "My favourite fest memory", "campus"],
  ["looking-for-friends", "Looking for friends who", "friends"],
  ["teach-me", "Teach me something about", "growth"],
  ["playlist", "The song that's on repeat for me", "music"],
] as const;

export const INTERESTS: [string, string, string][] = [
  ["coding", "Coding", "Tech"],
  ["robotics", "Robotics", "Tech"],
  ["ai", "AI & ML", "Tech"],
  ["design", "Design", "Creative"],
  ["photography", "Photography", "Creative"],
  ["sketching", "Sketching", "Creative"],
  ["writing", "Writing", "Creative"],
  ["films", "Films", "Culture"],
  ["anime", "Anime", "Culture"],
  ["books", "Books", "Culture"],
  ["theatre", "Theatre", "Culture"],
  ["standup", "Stand-up comedy", "Culture"],
  ["indie-music", "Indie music", "Music"],
  ["hiphop", "Hip-hop", "Music"],
  ["classical", "Classical music", "Music"],
  ["guitar", "Guitar", "Music"],
  ["singing", "Singing", "Music"],
  ["football", "Football", "Sports"],
  ["cricket", "Cricket", "Sports"],
  ["badminton", "Badminton", "Sports"],
  ["basketball", "Basketball", "Sports"],
  ["running", "Running", "Sports"],
  ["gym", "Gym", "Sports"],
  ["yoga", "Yoga", "Sports"],
  ["chess", "Chess", "Games"],
  ["board-games", "Board games", "Games"],
  ["gaming", "Video games", "Games"],
  ["cooking", "Cooking", "Food"],
  ["street-food", "Street food", "Food"],
  ["baking", "Baking", "Food"],
  ["trekking", "Trekking", "Outdoors"],
  ["travel", "Travel", "Outdoors"],
  ["stargazing", "Stargazing", "Outdoors"],
  ["volunteering", "Volunteering", "Community"],
  ["debate", "Debate", "Community"],
  ["startups", "Startups", "Community"],
  ["dance", "Dance", "Creative"],
  ["podcasts", "Podcasts", "Culture"],
  ["languages", "Languages", "Growth"],
  ["finance", "Finance", "Growth"],
];

/** DEMO hotspots — fictional names and positions on the stylised SVG map. Replace with the real inventory. */
/**
 * Campus spots, from the owner's list (2026-12-29). Positions come from OpenStreetMap through
 * `pnpm map:build`. Spots without one aren't on OpenStreetMap: an admin places them in
 * /admin → Hotspots instead of us guessing.
 */
type Spot = {
  slug: string;
  name: string;
  aliases: string[];
  category: "food" | "outdoors" | "sports";
  description: string;
  mapX: number | null;
  mapY: number | null;
};
const spot = (
  category: Spot["category"],
  slug: string,
  name: string,
  at: [number, number] | null,
  aliases: string[] = [],
): Spot => ({
  slug,
  name,
  aliases,
  category,
  description:
    category === "food"
      ? "A place to eat and chill on campus."
      : category === "sports"
        ? "Open ground for games and practice."
        : "An outdoor spot on campus.",
  mapX: at?.[0] ?? null,
  mapY: at?.[1] ?? null,
});
export const CAMPUS_SPOTS: Spot[] = [
  spot("food", "ic-arena", "IC Arena", null),
  spot("food", "hot-n-cold", "Hot N Cold", [655, 798], ["HNC"]),
  spot("food", "techno", "Techno", null),
  spot("food", "oc", "OC", [567, 174]),
  spot("food", "sharma-dhaba", "Sharma Dhaba", [499, 198]),
  spot("food", "chunnu-pan-shop", "Chunnu Pan Shop", null),
  spot("food", "laxmi-canteen", "Laxmi Canteen", [359, 705], ["Laxmi"]),
  spot("food", "nescafe", "Nescafé", null),
  spot("food", "dominos", "Domino's", null),
  spot("food", "chhotu-ka-dhaba", "Chhotu Ka Dhaba", [196, 412], ["Chotu Dhaba"]),
  spot("food", "pahan", "Pahan", [242, 499], ["Pahan Dhaba"]),
  spot("food", "h4-food-trucks", "H4 Food Trucks", [470, 618]),
  spot("food", "turchi", "Turchi", null),
  spot("outdoors", "upper-lawn", "Upper Lawn", [551, 696]),
  spot("outdoors", "lower-lawn", "Lower Lawn", [513, 594]),
  spot("outdoors", "riverside", "Riverside", null),
  spot("outdoors", "ncc-ground", "NCC Ground", [676, 853]),
  spot("outdoors", "shiv-mandir", "Shiv Mandir", [887, 729]),
  spot("sports", "sports-ground", "Sports Ground", [202, 52]),
  spot("outdoors", "campus-walk", "Campus Walk", null),
];
