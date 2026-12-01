import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError } from "./errors";
import { env } from "@/lib/env";

export type ApiError = { code: string; message: string; requestId: string };

function requestId() {
  return crypto.randomUUID();
}

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps a route handler: same-origin check for mutations, uniform `{code,message,requestId}`
 * errors, no raw internal/provider errors leaked, `no-store` caching on every API response.
 */
export function route<P = Record<string, string>>(
  fn: (req: NextRequest, ctx: { params: P; requestId: string }) => Promise<Response | unknown>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    const id = requestId();
    try {
      if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) assertSameOrigin(req);
      const params = ctx?.params ? await ctx.params : ({} as P);
      const result = await fn(req, { params, requestId: id });
      const res = result instanceof Response ? result : NextResponse.json(result ?? { ok: true });
      res.headers.set("Cache-Control", "no-store");
      res.headers.set("X-Request-Id", id);
      return res;
    } catch (err) {
      return errorResponse(err, id);
    }
  };
}

export function errorResponse(err: unknown, id: string) {
  let body: ApiError;
  let status: number;
  if (err instanceof AppError) {
    body = { code: err.code, message: err.message, requestId: id };
    status = err.status;
  } else if (err instanceof ZodError) {
    const first = err.issues[0];
    body = {
      code: "VALIDATION",
      message: first ? `${first.path.join(".") || "input"}: ${first.message}` : "Invalid input",
      requestId: id,
    };
    status = 400;
  } else {
    console.error(
      `[api] ${id} unhandled`,
      err instanceof Error ? err.name + ": " + err.message : "error",
    );
    body = { code: "INTERNAL", message: "Something went wrong. Please try again.", requestId: id };
    status = 500;
  }
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store", "X-Request-Id": id },
  });
}

export function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite && !["same-origin", "none"].includes(fetchSite)) {
    throw new AppError("FORBIDDEN", "Cross-site request rejected");
  }
  if (origin) {
    const allowed = new URL(env().APP_URL).origin;
    const self = req.nextUrl.origin;
    if (origin !== allowed && origin !== self)
      throw new AppError("FORBIDDEN", "Cross-site request rejected");
  }
}

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new AppError("VALIDATION", "Request body must be JSON");
  }
  return schema.parse(json);
}

export function query<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams.entries()));
}
