import { z } from "zod";
import { route } from "@/lib/http/handler";
import { requireUser } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import {
  deleteAccount,
  exportData,
  setAccountPaused,
  updateModeSettings,
} from "@/lib/services/account";
import { submitAppeal } from "@/lib/services/admin";

export const GET = route(async () => {
  const { userId } = await requireUser();
  const data = await exportData(userId);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="flames-export.json"',
    },
  });
});

export const POST = route(async (req) => {
  const { userId } = await requireUser();
  const b = (await req.json()) as { action?: string };
  switch (b.action) {
    case "pause":
    case "resume":
      await setAccountPaused(userId, b.action === "pause");
      return { ok: true };
    case "mode":
      await updateModeSettings(userId, b);
      return { ok: true };
    case "appeal":
      return submitAppeal(userId, b);
    case "delete": {
      const { confirm } = z.object({ confirm: z.string() }).parse(b);
      await deleteAccount(userId, confirm);
      const res = Response.json({ ok: true });
      return res;
    }
  }
  throw new AppError("VALIDATION", "Unknown action");
});
