import { route } from "@/lib/http/handler";
import { requireMember } from "@/lib/authorization/actor";
import { db } from "@/lib/db";
import { AppError } from "@/lib/http/errors";

/** Curated public hotspots for a match: shared favourites first. No location tracking. */
export const GET = route(async (req) => {
  const { userId } = await requireMember();
  const matchId = req.nextUrl.searchParams.get("matchId") ?? "";
  const m = await db.match.findUnique({ where: { id: matchId } });
  if (!m || m.status !== "ACTIVE" || (m.userLowId !== userId && m.userHighId !== userId))
    throw new AppError("NOT_FOUND", "Match not found");
  const other = m.userLowId === userId ? m.userHighId : m.userLowId;
  const favs = await db.profileHotspot.findMany({ where: { userId: { in: [userId, other] } } });
  const count = new Map<string, number>();
  favs.forEach((f) => count.set(f.hotspotId, (count.get(f.hotspotId) ?? 0) + 1));
  const hotspots = await db.hotspot.findMany({ where: { active: true } });
  const ranked = hotspots
    .map((h) => ({
      id: h.id,
      name: h.name,
      category: h.category,
      description: h.description,
      shared: (count.get(h.id) ?? 0) === 2,
      isDemo: h.isDemo,
    }))
    .sort((a, b) => Number(b.shared) - Number(a.shared) || a.name.localeCompare(b.name))
    .slice(0, 5);
  return { items: ranked };
});
