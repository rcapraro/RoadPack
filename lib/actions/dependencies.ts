"use server";

import { updateTag } from "next/cache";
import { getTranslations } from "next-intl/server";
import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { dependencies } from "@/lib/db/schema";
import { dependencySchema, wouldCreateCycle } from "@/lib/domain/validation";
import { listDependencyEdges, ROADMAP_TAG } from "@/lib/queries";
import { requireAuth, unauthorized } from "@/lib/actions/auth-guard";
import type { ActionResult } from "@/lib/actions/types";
import { flattenZodError } from "@/lib/actions/utils";

export async function createDependency(input: unknown): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  const t = await getTranslations("Errors");
  const parsed = dependencySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: t("validationFailed"),
      fieldErrors: flattenZodError(parsed.error),
    };
  }

  const { sourceIncrementId, targetIncrementId, type } = parsed.data;

  const edges = await listDependencyEdges();

  // Reject exact duplicates (same pair AND type) — the DB has no unique
  // constraint, so two identical edges would otherwise pile up.
  if (
    edges.some(
      (e) =>
        e.sourceIncrementId === sourceIncrementId &&
        e.targetIncrementId === targetIncrementId &&
        e.type === type,
    )
  ) {
    return { ok: false, error: t("dependencyDuplicate") };
  }

  // Cycle check only matters for ordering edges (depends_on / blocks);
  // wouldCreateCycle returns false for relates_to anyway.
  if (wouldCreateCycle(edges, sourceIncrementId, targetIncrementId, type)) {
    return { ok: false, error: t("dependencyCycle") };
  }

  const [row] = await db
    .insert(dependencies)
    .values({ ...parsed.data })
    .returning({ id: dependencies.id });

  updateTag(ROADMAP_TAG);
  return { ok: true, id: row.id };
}

export async function deleteDependency(id: string): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  await db.delete(dependencies).where(eq(dependencies.id, id));

  updateTag(ROADMAP_TAG);
  return { ok: true };
}
