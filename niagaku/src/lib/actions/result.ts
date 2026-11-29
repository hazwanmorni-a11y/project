import type { z } from "zod";

export type ActionError = { ok: false; error: string; fieldErrors?: Record<string, string> };
export type ActionResult<T extends object = object> = ({ ok: true } & T) | ActionError;

export function fromZodError(error: z.ZodError): ActionError {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
}

export function fail(error: string, fieldErrors?: Record<string, string>): ActionError {
  return { ok: false, error, fieldErrors };
}

/** Postgres/PostgREST error -> safe, human message. Never leak internals. */
export function dbError(error: { code?: string; message?: string } | null): ActionError {
  switch (error?.code) {
    case "23505":
      return fail("That link name is already taken.", { slug: "That link name is already taken." });
    case "42501":
      return fail("You don't have permission to do that.");
    case "P0001":
    case "P0002":
      return fail(error.message ?? "Request could not be completed.");
    default:
      console.error("Database error", error);
      return fail("Something went wrong. Please try again.");
  }
}
