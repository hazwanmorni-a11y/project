/** Absolute base URL used for links shared outside the app (magic links, shop links, QR). */
export function siteUrl(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  return url.replace(/\/+$/, "");
}

/** Only allow same-site relative redirects ("/app/..."), never "//evil.com" or absolute URLs. */
export function safeNextPath(value: string | null | undefined, fallback = "/app"): string {
  if (!value) return fallback;
  let path = value;
  try {
    const parsed = new URL(value, siteUrl());
    if (parsed.origin !== new URL(siteUrl()).origin) return fallback;
    path = parsed.pathname + parsed.search;
  } catch {
    return fallback;
  }
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return fallback;
  return path;
}
