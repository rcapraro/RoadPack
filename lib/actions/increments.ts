"use server";

import { updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { db } from "@/lib/db";
import { increments, kpis } from "@/lib/db/schema";
import { ROADMAP_TAG } from "@/lib/queries";
import { incrementSchema } from "@/lib/domain/validation";
import { requireAuth, unauthorized } from "@/lib/actions/auth-guard";
import type { ActionResult } from "@/lib/actions/types";
import { flattenZodError } from "@/lib/actions/utils";

export async function createIncrement(input: unknown): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  const t = await getTranslations("Errors");
  const parsed = incrementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: t("validationFailed"),
      fieldErrors: flattenZodError(parsed.error),
    };
  }

  const { kpis: kpiInputs, ...incrementData } = parsed.data;

  const [row] = await db
    .insert(increments)
    .values({ ...incrementData })
    .returning({ id: increments.id });

  if (kpiInputs.length) {
    await db
      .insert(kpis)
      .values(kpiInputs.map((k) => ({ ...k, incrementId: row.id })));
  }

  updateTag(ROADMAP_TAG);
  return { ok: true, id: row.id };
}

export async function updateIncrement(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  const t = await getTranslations("Errors");
  const parsed = incrementSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: t("validationFailed"),
      fieldErrors: flattenZodError(parsed.error),
    };
  }

  const { kpis: kpiInputs, ...incrementData } = parsed.data;

  await db
    .update(increments)
    .set({ ...incrementData, updatedAt: new Date() })
    .where(eq(increments.id, id));

  // Replace KPIs wholesale — simplest reliable approach for a small set.
  await db.delete(kpis).where(eq(kpis.incrementId, id));
  if (kpiInputs.length) {
    await db
      .insert(kpis)
      .values(kpiInputs.map((k) => ({ ...k, incrementId: id })));
  }

  updateTag(ROADMAP_TAG);
  return { ok: true, id };
}

export type IncrementDateChange = {
  id: string;
  startDate: string;
  endDate: string;
};

/**
 * Lightweight update for drag-to-reposition / resize on the timeline. Accepts a
 * BATCH: a single drag can move a bar AND its dependents (move_dependencies), so
 * the client coalesces all affected bars into one call. Validating every change
 * up front and revalidating with a single updateTag(ROADMAP_TAG) means one cache
 * invalidation — hence one chart re-init — per gesture, instead of one per bar.
 * A bad entry rejects the whole batch before any write. Only dates are touched.
 */
export async function updateIncrementDates(
  changes: IncrementDateChange[],
): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  const t = await getTranslations("Errors");

  if (changes.length === 0) return { ok: true };

  const isISO = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
  for (const { startDate, endDate } of changes) {
    if (!isISO(startDate) || !isISO(endDate)) {
      return { ok: false, error: t("invalidDate") };
    }
    if (endDate < startDate) {
      return { ok: false, error: t("endBeforeStart") };
    }
  }

  const now = new Date();
  for (const { id, startDate, endDate } of changes) {
    await db
      .update(increments)
      .set({ startDate, endDate, updatedAt: now })
      .where(eq(increments.id, id));
  }

  updateTag(ROADMAP_TAG);
  return { ok: true };
}

export async function deleteIncrement(id: string): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  // KPIs and dependency edges cascade via FK constraints.
  await db.delete(increments).where(eq(increments.id, id));

  updateTag(ROADMAP_TAG);
  return { ok: true };
}
