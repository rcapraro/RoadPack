import { z } from "zod";

import type { Dependency } from "@/lib/db/schema";
import {
  precedenceEdge,
  type DependencyType,
  type IncrementWithRelations,
} from "./types";

// ---------------------------------------------------------------------------
// Zod schemas (shared by forms and server actions)
// ---------------------------------------------------------------------------
export const productSchema = z.object({
  name: z.string().trim().min(1, "nameRequired").max(120, "tooLong"),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, {
      message: "colorHex",
    }),
  owner: z.string().trim().max(120, "tooLong").optional().default(""),
  description: z.string().trim().max(2000, "tooLong").optional().default(""),
  status: z.enum(["discovery", "active", "maintenance", "sunset"]),
  strategicHorizon: z
    .string()
    .trim()
    .max(120, "tooLong")
    .optional()
    .default(""),
});

export type ProductInput = z.infer<typeof productSchema>;

const kpiSchema = z.object({
  label: z.string().trim().min(1, "kpiLabelRequired").max(120, "tooLong"),
  target: z.string().trim().max(60, "tooLong").optional().default(""),
  current: z.string().trim().max(60, "tooLong").optional().default(""),
  unit: z.string().trim().max(30, "tooLong").optional().default(""),
});

export const incrementSchema = z
  .object({
    productId: z.uuid("selectProduct"),
    title: z.string().trim().min(1, "titleRequired").max(160, "tooLong"),
    description: z.string().trim().max(4000, "tooLong").optional().default(""),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "invalidDate" }),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "invalidDate" }),
    status: z.enum([
      "planned",
      "in_progress",
      "blocked",
      "done",
      "cancelled",
    ]),
    value: z.coerce.number().min(0, "outOfRange").default(0),
    cost: z.coerce.number().min(0, "outOfRange").default(0),
    currency: z
      .string()
      .trim()
      .min(1, "outOfRange")
      .max(8, "tooLong")
      .default("EUR"),
    owner: z.string().trim().max(120, "tooLong").optional().default(""),
    confidence: z.coerce
      .number()
      .int("outOfRange")
      .min(0, "outOfRange")
      .max(100, "outOfRange")
      .default(70),
    riskLevel: z.enum(["low", "medium", "high"]),
    priority: z.enum(["low", "medium", "high", "critical"]),
    effort: z.coerce.number().int("outOfRange").min(0, "outOfRange").default(0),
    progress: z.coerce
      .number()
      .int("outOfRange")
      .min(0, "outOfRange")
      .max(100, "outOfRange")
      .default(0),
    tags: z.array(z.string().trim().min(1)).default([]),
    targetSegment: z.string().trim().max(160, "tooLong").optional().default(""),
    businessGoal: z.string().trim().max(500, "tooLong").optional().default(""),
    notes: z.string().trim().max(4000, "tooLong").optional().default(""),
    kpis: z.array(kpiSchema).default([]),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: "endBeforeStart",
    path: ["endDate"],
  });

export type IncrementInput = z.infer<typeof incrementSchema>;

export const dependencySchema = z
  .object({
    sourceIncrementId: z.uuid(),
    targetIncrementId: z.uuid(),
    type: z.enum(["depends_on", "blocks", "relates_to"]),
    criticality: z.enum(["low", "medium", "high"]),
  })
  .refine((v) => v.sourceIncrementId !== v.targetIncrementId, {
    message: "selfDependency",
    path: ["targetIncrementId"],
  });

export type DependencyInput = z.infer<typeof dependencySchema>;

// ---------------------------------------------------------------------------
// Business rules / graph helpers
// ---------------------------------------------------------------------------

/**
 * Detects whether adding the dependency `source —type→ target` would introduce
 * a cycle in the PRECEDENCE graph (an edge `X → Y` means X must finish before Y
 * starts). Edges are oriented via {@link precedenceEdge}, so `depends_on` and
 * `blocks` contribute in their correct, opposite directions; `relates_to`
 * imposes no ordering and never forms a cycle. Returns true if a cycle would
 * form.
 */
export function wouldCreateCycle(
  edges: Pick<Dependency, "sourceIncrementId" | "targetIncrementId" | "type">[],
  source: string,
  target: string,
  type: DependencyType,
): boolean {
  if (source === target) return true;

  const candidate = precedenceEdge(source, target, type);
  if (!candidate) return false; // relates_to: no ordering, no cycle.

  // Build the precedence adjacency from existing ordering edges, then add the
  // candidate edge in the same orientation.
  const adjacency = new Map<string, string[]>();
  const addEdge = (from: string, to: string) => {
    const list = adjacency.get(from) ?? [];
    list.push(to);
    adjacency.set(from, list);
  };

  for (const edge of edges) {
    const pe = precedenceEdge(
      edge.sourceIncrementId,
      edge.targetIncrementId,
      edge.type,
    );
    if (pe) addEdge(pe[0], pe[1]);
  }
  const [before, after] = candidate;
  addEdge(before, after);

  // DFS from `after` — if we can already reach `before`, the new edge closes a
  // loop (after must precede before, yet before must precede after).
  const stack = [after];
  const visited = new Set<string>();
  while (stack.length) {
    const node = stack.pop()!;
    if (node === before) return true;
    if (visited.has(node)) continue;
    visited.add(node);
    for (const next of adjacency.get(node) ?? []) stack.push(next);
  }
  return false;
}

export type IncrementWarning = {
  kind: "schedule" | "cycle" | "blocked";
  key: string;
  values?: Record<string, string | number>;
};

/**
 * Warnings for a single increment, derived from its OUTGOING edges
 * (`increment.dependencies`, where this increment is the source):
 *  - depends_on: a prerequisite the increment relies on ends after the
 *    increment starts (the increment starts too early).
 *  - blocks: the increment it blocks starts before this increment ends (the
 *    blocked item starts too early).
 *  - status is "blocked".
 * The direction is taken from {@link precedenceEdge} so `blocks` is no longer
 * treated like `depends_on`.
 */
export function computeIncrementWarnings(
  increment: IncrementWithRelations,
): IncrementWarning[] {
  const warnings: IncrementWarning[] = [];

  for (const dep of increment.dependencies) {
    if (dep.type === "depends_on") {
      // The target must finish before this increment starts.
      if (dep.targetEndDate && increment.startDate < dep.targetEndDate) {
        warnings.push({
          kind: "schedule",
          key: "startsBeforeDependencyEnds",
          values: {
            start: increment.startDate,
            dep: dep.targetTitle,
            end: dep.targetEndDate,
          },
        });
      }
    } else if (dep.type === "blocks") {
      // This increment must finish before the blocked target starts.
      if (dep.targetStartDate && dep.targetStartDate < increment.endDate) {
        warnings.push({
          kind: "schedule",
          key: "blockedStartsBeforeEnd",
          values: {
            dep: dep.targetTitle,
            start: dep.targetStartDate,
            end: increment.endDate,
          },
        });
      }
    }
  }

  if (increment.status === "blocked") {
    warnings.push({
      kind: "blocked",
      key: "currentlyBlocked",
    });
  }

  return warnings;
}
