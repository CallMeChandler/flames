import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/authorization/actor";
import { errorResponse } from "@/lib/http/handler";
import { AppError } from "@/lib/http/errors";
import { GIF_ID, gifs, gifsEnabled } from "@/lib/gifs";

/**
 * GIF media proxy. Signed-in members only; ids are validated and media is fetched from the
 * provider's own hosts by the server (never an arbitrary URL). GIFs are public content, so a
 * private browser cache is allowed here, unlike member media.
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const reqId = crypto.randomUUID();
  try {
    await requireUser();
    const { id } = await ctx.params;
    if (!gifsEnabled() || !GIF_ID.test(id)) throw new AppError("NOT_FOUND", "Not found");
    const size = req.nextUrl.searchParams.get("size") === "preview" ? "preview" : "full";
    const media = await gifs().media(id, size);
    if (!media) throw new AppError("NOT_FOUND", "Not found");
    return new NextResponse(new Uint8Array(media.bytes), {
      headers: {
        "Content-Type": media.contentType,
        "Cache-Control": "private, max-age=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return errorResponse(err, reqId);
  }
}
