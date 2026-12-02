import { route } from "@/lib/http/handler";
import { requireStaff } from "@/lib/authorization/actor";
import { AppError } from "@/lib/http/errors";
import { claimReport } from "@/lib/services/admin";

export const POST = route<{ id: string; action: string }>(async (_req, { params }) => {
  const { userId, role } = await requireStaff();
  if (params.action !== "claim" && params.action !== "release")
    throw new AppError("NOT_FOUND", "Unknown action");
  await claimReport(userId, role, params.id, params.action === "release");
  return { ok: true };
});
