import type { Session } from "next-auth";
import { getTranslations } from "next-intl/server";

import { auth } from "@/lib/auth";
import type { ActionResult } from "@/lib/actions/types";

/**
 * Returns the current session, or `null` when the request is unauthenticated
 * (e.g. an expired session). Callers convert `null` into a typed
 * {@link unauthorized} ActionResult so the failure surfaces as a toast instead
 * of an unhandled rejection that loses the user's form input.
 */
export async function requireAuth(): Promise<Session | null> {
  const session = await auth();
  return session?.user ? session : null;
}

/** Standard ActionResult for an unauthenticated request. */
export async function unauthorized(): Promise<
  Extract<ActionResult, { ok: false }>
> {
  const t = await getTranslations("Errors");
  return { ok: false, error: t("unauthorized") };
}
