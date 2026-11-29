export const SLUG_MIN = 3;
export const SLUG_MAX = 40;

/** Paths and words that must never be a business slug. */
export const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "auth",
  "b",
  "book",
  "dashboard",
  "help",
  "i",
  "invite",
  "l",
  "login",
  "logout",
  "new",
  "niagaku",
  "o",
  "offline",
  "onboarding",
  "settings",
  "signup",
  "static",
  "support",
  "www",
]);

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, "");
}

export type SlugProblem = "too_short" | "too_long" | "invalid" | "reserved";

export function checkSlug(slug: string): SlugProblem | null {
  if (slug.length < SLUG_MIN) return "too_short";
  if (slug.length > SLUG_MAX) return "too_long";
  if (!SLUG_PATTERN.test(slug) || slug.includes("--")) return "invalid";
  if (RESERVED_SLUGS.has(slug)) return "reserved";
  return null;
}
