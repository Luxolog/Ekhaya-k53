const allowedOrigins = () => (Deno.env.get("K53_ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((value) => value.trim().replace(/\/$/, ""))
  .filter(Boolean);

function isDevelopmentOrigin(origin: string) {
  try {
    const url = new URL(origin);
    return (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
      (url.protocol === "http:" || url.protocol === "https:");
  } catch {
    return false;
  }
}

export function rejectDisallowedOrigin(req: Request): boolean {
  const origin = req.headers.get("Origin");
  if (!origin) return false;
  const normalized = origin.replace(/\/$/, "");
  return !allowedOrigins().includes(normalized) && !isDevelopmentOrigin(normalized);
}

export function corsHeadersFor(req: Request): HeadersInit {
  const origin = req.headers.get("Origin");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && !rejectDisallowedOrigin(req)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}
