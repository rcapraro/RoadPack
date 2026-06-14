"use server";

import { updateTag } from "next/cache";
import { eq } from "drizzle-orm";
import { getTranslations } from "next-intl/server";

import { db } from "@/lib/db";
import { products } from "@/lib/db/schema";
import { ROADMAP_TAG } from "@/lib/queries";
import { productSchema } from "@/lib/domain/validation";
import { requireAuth, unauthorized } from "@/lib/actions/auth-guard";
import type { ActionResult } from "@/lib/actions/types";
import { flattenZodError } from "@/lib/actions/utils";

export async function createProduct(input: unknown): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    const t = await getTranslations("Errors");
    return { ok: false, error: t("validationFailed"), fieldErrors: flattenZodError(parsed.error) };
  }

  const [row] = await db
    .insert(products)
    .values({ ...parsed.data })
    .returning({ id: products.id });

  updateTag(ROADMAP_TAG);
  return { ok: true, id: row.id };
}

export async function updateProduct(
  id: string,
  input: unknown,
): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    const t = await getTranslations("Errors");
    return { ok: false, error: t("validationFailed"), fieldErrors: flattenZodError(parsed.error) };
  }

  await db
    .update(products)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(products.id, id));

  updateTag(ROADMAP_TAG);
  return { ok: true, id };
}

export async function setProductArchived(
  id: string,
  archived: boolean,
): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  await db
    .update(products)
    .set({ archived, updatedAt: new Date() })
    .where(eq(products.id, id));

  updateTag(ROADMAP_TAG);
  return { ok: true, id };
}

export async function deleteProduct(id: string): Promise<ActionResult> {
  if (!(await requireAuth())) return unauthorized();
  // Increments, KPIs and dependencies cascade via FK constraints.
  await db.delete(products).where(eq(products.id, id));

  updateTag(ROADMAP_TAG);
  return { ok: true };
}
