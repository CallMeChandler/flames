import "server-only";
import sharp from "sharp";
import { env } from "@/lib/env";

/**
 * GIF search. Privacy design: the browser only ever talks to FLAMES. Search queries are sent
 * server-to-server without any member identifier, and media is fetched by the server and
 * re-served from our origin, so the provider never receives members' IPs, cookies or user agents.
 * Results are limited to the configured content rating ("g" by default).
 */
export type Gif = { id: string; title: string; width: number; height: number };
export type GifMedia = { bytes: Buffer; contentType: string };

export interface GifProvider {
  readonly name: "dev" | "giphy";
  search(q: string, limit: number): Promise<Gif[]>;
  trending(limit: number): Promise<Gif[]>;
  get(id: string): Promise<Gif | null>;
  media(id: string, size: "preview" | "full"): Promise<GifMedia | null>;
}

export const GIF_ID = /^[A-Za-z0-9_-]{3,64}$/;

// ─────────────── GIPHY (server-side only) ───────────────
type GiphyImage = { url?: string; width?: string; height?: string };
type GiphyItem = {
  id: string;
  title?: string;
  rating?: string;
  images?: { fixed_width?: GiphyImage; fixed_width_small?: GiphyImage; downsized?: GiphyImage };
};
const ALLOWED_RATINGS = { g: ["g"], pg: ["g", "pg"] } as const;

async function giphy(path: string, params: Record<string, string>) {
  const e = env();
  const qs = new URLSearchParams({ api_key: e.GIPHY_API_KEY ?? "", ...params });
  const res = await fetch(`https://api.giphy.com/v1/gifs${path}?${qs}`, {
    headers: { accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`gif provider ${res.status}`);
  return (await res.json()) as { data: GiphyItem | GiphyItem[] };
}
function ratingOk(item: GiphyItem) {
  return (ALLOWED_RATINGS[env().GIF_CONTENT_RATING] as readonly string[]).includes(
    item.rating ?? "",
  );
}
function toGif(item: GiphyItem): Gif | null {
  const img = item.images?.fixed_width;
  if (!GIF_ID.test(item.id) || !img?.url || !ratingOk(item)) return null;
  return {
    id: item.id,
    title: (item.title ?? "GIF").slice(0, 80),
    width: Number(img.width) || 200,
    height: Number(img.height) || 200,
  };
}
/** Only fetch media from GIPHY's own media hosts (no open proxy). */
function safeMediaUrl(u: string | undefined) {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === "https:" && /(^|\.)giphy\.com$/.test(url.hostname) ? url : null;
  } catch {
    return null;
  }
}

/** Small in-process cache so repeat views don't refetch from the provider. Public media only. */
const mediaCache = new Map<string, GifMedia>();
function remember(key: string, m: GifMedia) {
  if (mediaCache.size >= 300) mediaCache.delete(mediaCache.keys().next().value!);
  mediaCache.set(key, m);
  return m;
}

const giphyProvider: GifProvider = {
  name: "giphy",
  async search(q, limit) {
    const r = await giphy("/search", {
      q,
      limit: String(limit),
      rating: env().GIF_CONTENT_RATING,
      lang: "en",
    });
    return (r.data as GiphyItem[]).map(toGif).filter((g): g is Gif => !!g);
  },
  async trending(limit) {
    const r = await giphy("/trending", { limit: String(limit), rating: env().GIF_CONTENT_RATING });
    return (r.data as GiphyItem[]).map(toGif).filter((g): g is Gif => !!g);
  },
  async get(id) {
    if (!GIF_ID.test(id)) return null;
    try {
      return toGif((await giphy(`/${id}`, {})).data as GiphyItem);
    } catch {
      return null;
    }
  },
  async media(id, size) {
    if (!GIF_ID.test(id)) return null;
    const cached = mediaCache.get(`${id}:${size}`);
    if (cached) return cached;
    const item = (await giphy(`/${id}`, {})).data as GiphyItem;
    if (!ratingOk(item)) return null;
    const img = size === "preview" ? item.images?.fixed_width_small : item.images?.fixed_width;
    const url = safeMediaUrl(img?.url);
    if (!url) return null;
    const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/^image\/(gif|webp)$/.test(type)) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.byteLength > 8 * 1024 * 1024) return null;
    return remember(`${id}:${size}`, { bytes, contentType: type });
  },
};

// ─────────────── LOCAL DEVELOPMENT SUBSTITUTE ───────────────
/** Generated, clearly labelled "DEMO GIF" animations. No third-party content, no network. */
const DEV_GIFS: { id: string; title: string; color: string; tags: string[] }[] = [
  { id: "demo-wave", title: "Demo wave", color: "#FF416C", tags: ["hi", "hello", "wave"] },
  { id: "demo-laugh", title: "Demo laugh", color: "#FF7255", tags: ["lol", "haha", "funny"] },
  { id: "demo-yes", title: "Demo yes", color: "#3fa66b", tags: ["yes", "ok", "sure"] },
  { id: "demo-wow", title: "Demo wow", color: "#A78BFA", tags: ["wow", "omg", "shock"] },
  { id: "demo-coffee", title: "Demo coffee", color: "#FFAD66", tags: ["coffee", "chai", "tea"] },
  { id: "demo-study", title: "Demo study", color: "#4c7be2", tags: ["study", "exam", "library"] },
];
const devCache = new Map<string, Buffer>();
async function renderDev(g: (typeof DEV_GIFS)[number], w: number) {
  const key = `${g.id}:${w}`;
  const hit = devCache.get(key);
  if (hit) return hit;
  const h = Math.round(w * 0.75);
  const frames = await Promise.all(
    [0, 1, 2, 3, 4, 5].map((i) =>
      sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${g.color}"/><circle cx="${w * (0.2 + i * 0.12)}" cy="${h * 0.42}" r="${w * 0.08}" fill="#fff" opacity="0.9"/><text x="50%" y="${h * 0.82}" font-size="${w * 0.08}" text-anchor="middle" fill="#fff" font-family="sans-serif" font-weight="700">DEMO GIF · ${g.title.replace("Demo ", "")}</text></svg>`,
        ),
      )
        .png()
        .toBuffer(),
    ),
  );
  const out = await sharp(frames, { join: { animated: true } })
    .gif({ delay: 140, loop: 0 })
    .toBuffer();
  devCache.set(key, out);
  return out;
}
const toDevGif = (g: (typeof DEV_GIFS)[number]): Gif => ({
  id: g.id,
  title: g.title,
  width: 200,
  height: 150,
});
const devProvider: GifProvider = {
  name: "dev",
  async search(q, limit) {
    const t = q.toLowerCase();
    return DEV_GIFS.filter(
      (g) => g.tags.some((x) => x.includes(t)) || g.title.toLowerCase().includes(t),
    )
      .slice(0, limit)
      .map(toDevGif);
  },
  async trending(limit) {
    return DEV_GIFS.slice(0, limit).map(toDevGif);
  },
  async get(id) {
    const g = DEV_GIFS.find((x) => x.id === id);
    return g ? toDevGif(g) : null;
  },
  async media(id, size) {
    const g = DEV_GIFS.find((x) => x.id === id);
    if (!g) return null;
    return { bytes: await renderDev(g, size === "preview" ? 120 : 200), contentType: "image/gif" };
  },
};

export function gifs(): GifProvider {
  return env().GIF_PROVIDER === "giphy" ? giphyProvider : devProvider;
}

export function gifsEnabled() {
  return env().FEATURE_GIFS;
}

export function gifUrl(id: string, size: "preview" | "full" = "full") {
  return `/api/gifs/${encodeURIComponent(id)}?size=${size}`;
}
