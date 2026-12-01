import { z } from "zod";
import { route, query } from "@/lib/http/handler";
import { requireMember } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { rateLimit } from "@/lib/http/rate-limit";
import { gifs, gifsEnabled, gifUrl } from "@/lib/gifs";

/** Server-side GIF search: the provider sees the query text only, never who asked. */
export const GET = route(async (req) => {
  const { userId } = await requireMember();
  if (!gifsEnabled()) throw new AppError("FORBIDDEN", "GIFs aren't available yet");
  await rateLimit(`gif-search:${userId}`, 60, 60);
  const { q } = query(req, z.object({ q: z.string().trim().max(50).optional() }));
  let items;
  try {
    items = q ? await gifs().search(q, 24) : await gifs().trending(24);
  } catch {
    throw new AppError("INTERNAL", "GIF search is unavailable right now");
  }
  return {
    items: items.map((g) => ({
      ...g,
      previewUrl: gifUrl(g.id, "preview"),
      url: gifUrl(g.id, "full"),
    })),
  };
});
