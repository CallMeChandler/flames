import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { storage, verifyLocalSignature } from "@/lib/storage";
import { MAX_UPLOAD_BYTES } from "@/lib/storage/image";

/** LOCAL DEVELOPMENT ONLY: emulates a presigned PUT into the quarantine prefix. */
export async function PUT(req: NextRequest) {
  if (env().STORAGE_PROVIDER !== "local") return new NextResponse(null, { status: 404 });
  const p = req.nextUrl.searchParams;
  const key = p.get("key") ?? "";
  if (
    !key.startsWith("quarantine/") ||
    !verifyLocalSignature("put", key, p.get("exp") ?? "", p.get("sig") ?? "")
  )
    return new NextResponse(null, { status: 403 });
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.byteLength > MAX_UPLOAD_BYTES) return new NextResponse(null, { status: 413 });
  await storage().put(key, buf, req.headers.get("content-type") ?? "application/octet-stream");
  return new NextResponse(null, { status: 200 });
}
