import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { searchCrushCandidates } from "@/lib/services/spark";

export const GET = route(async (req) => {
  const { userId } = await requireUser();
  return {
    items: await searchCrushCandidates(
      userId,
      (req.nextUrl.searchParams.get("q") ?? "").slice(0, 40),
    ),
  };
});
