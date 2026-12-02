import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { listHotspots } from "@/lib/services/hangouts";

export const GET = route(async () => {
  await requireUser();
  const [prompts, interests, hotspots] = await Promise.all([
    db.promptDefinition.findMany({
      where: { active: true },
      orderBy: { category: "asc" },
      select: { id: true, text: true, category: true },
    }),
    db.interest.findMany({
      orderBy: [{ category: "asc" }, { label: "asc" }],
      select: { slug: true, label: true, category: true },
    }),
    listHotspots(),
  ]);
  const e = env();
  return {
    prompts,
    interests,
    hotspots,
    flags: {
      cannabis: e.ENABLE_CANNABIS_PREFERENCES,
      doubleDates: e.FEATURE_DOUBLE_DATES,
      missedConnections: e.FEATURE_MISSED_CONNECTIONS,
      flamesGame: e.FEATURE_FLAMES_GAME,
      chatImages: e.FEATURE_CHAT_IMAGES,
      gifs: e.FEATURE_GIFS,
      gifProvider: e.GIF_PROVIDER,
      crushMax: e.CRUSH_MAX_ACTIVE,
      verificationProvider: e.VERIFICATION_PROVIDER,
      demoMode: e.DEMO_MODE,
    },
  };
});
