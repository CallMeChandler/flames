import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { storage, verifyLocalSignature } from "@/lib/storage";

/** LOCAL DEVELOPMENT ONLY: serves HMAC-signed, expiring reads from .local/storage. */
export async function GET(req: NextRequest) {
  if (env().STORAGE_PROVIDER !== "local") return new NextResponse(null, { status: 404 });
  const p = req.nextUrl.searchParams;
  const key = p.get("key") ?? "";
  if (!verifyLocalSignature("get", key, p.get("exp") ?? "", p.get("sig") ?? ""))
    return new NextResponse(null, { status: 403 });
  const bytes = await storage().get(key);
  if (!bytes) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
