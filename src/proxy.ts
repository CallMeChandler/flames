import { NextResponse, type NextRequest } from "next/server";

/**
 * Security headers + per-request CSP nonce. Not an auth layer (route handlers/pages enforce
 * authorization). Geolocation is denied at the browser level: FLAMES never uses live location.
 */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  // The configured S3-compatible bucket (e.g. Neon Object Storage) serves presigned photo URLs.
  let s3 = "";
  try {
    if (process.env.STORAGE_PROVIDER === "s3" && process.env.S3_ENDPOINT)
      s3 = ` ${new URL(process.env.S3_ENDPOINT).origin}`;
  } catch {}
  const csp = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' is needed by the AWS liveness detector (TensorFlow.js WASM backend).
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes are required by Motion/SSR-rendered styles; scripts stay strict.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: https://*.r2.cloudflarestorage.com${s3}`,
    "media-src 'self' blob:",
    "font-src 'self'",
    `connect-src 'self' https://*.r2.cloudflarestorage.com${s3} https://*.ably.io wss://*.ably.io https://*.ably-realtime.com wss://*.ably-realtime.com https://*.ably.net wss://*.ably.net https://*.amazonaws.com wss://*.amazonaws.com https://cdn.jsdelivr.net`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  res.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()",
  );
  if (!dev)
    res.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  // Authenticated pages must never be stored by shared or browser caches.
  if (!request.nextUrl.pathname.startsWith("/_next/"))
    res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|icon|apple-touch-icon|sw.js|manifest.webmanifest).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
