import { z } from "zod";
import { body, route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { banAct, listBans, lookupForBan } from "@/lib/services/bans";

/** Account and email bans (ADMIN only). Never IP addresses: campus networks share them. */
export const GET = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  const lookup = req.nextUrl.searchParams.get("lookup");
  if (lookup) return lookupForBan(userId, lookup);
  return { items: await listBans(userId, { lifted: req.nextUrl.searchParams.has("lifted") }) };
});

export const POST = route(async (req) => {
  const { userId } = await requireStaff("ADMIN");
  return banAct(userId, await body(req, z.unknown()));
});
