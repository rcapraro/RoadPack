import type {
  Dependency,
  Increment,
  Kpi,
  Product,
} from "@/lib/db/schema";

export type { Product } from "@/lib/db/schema";

export type IncrementStatus = Increment["status"];
export type ProductStatus = Product["status"];
export type RiskLevel = Increment["riskLevel"];
export type Priority = Increment["priority"];
export type DependencyType = Dependency["type"];
export type Criticality = Dependency["criticality"];

/**
 * Orient a dependency as a precedence edge `[before, after]`: `before` must
 * finish before `after` starts.
 *   depends_on(s, t) ⟹ t precedes s  → [t, s]
 *   blocks(s, t)     ⟹ s precedes t  → [s, t]
 *   relates_to       ⟹ no ordering    → null
 * Shared by the Gantt layout, cycle detection and schedule warnings so the
 * three never diverge on direction (the `blocks`/`depends_on` asymmetry).
 */
export function precedenceEdge(
  source: string,
  target: string,
  type: DependencyType,
): readonly [before: string, after: string] | null {
  if (type === "depends_on") return [target, source];
  if (type === "blocks") return [source, target];
  return null;
}

/** A dependency resolved with the names/products of both endpoints. */
export type ResolvedDependency = Dependency & {
  sourceTitle: string;
  sourceProductId: string;
  sourceProductName: string;
  sourceStartDate: string;
  sourceEndDate: string;
  targetTitle: string;
  targetProductId: string;
  targetProductName: string;
  targetStartDate: string;
  targetEndDate: string;
  isCrossProduct: boolean;
};

/** An increment enriched with its KPIs and resolved dependency edges. */
export type IncrementWithRelations = Increment & {
  productName: string;
  productColor: string;
  kpis: Kpi[];
  /** Edges where this increment is the source. */
  dependencies: ResolvedDependency[];
  /** Edges where this increment is the target. */
  dependents: ResolvedDependency[];
};

/** The full roadmap aggregate consumed by the UI. */
export type RoadmapData = {
  products: Product[];
  increments: IncrementWithRelations[];
  dependencies: ResolvedDependency[];
};

// ---------------------------------------------------------------------------
// Display metadata
// ---------------------------------------------------------------------------
// Human-readable labels for these enums live in the i18n message catalogs
// (messages/*.json) under the Status / ProductStatus / Risk / Priority /
// DependencyType namespaces, resolved at render time via next-intl.

export const INCREMENT_STATUSES: IncrementStatus[] = [
  "planned",
  "in_progress",
  "blocked",
  "done",
  "cancelled",
];

export const PRODUCT_STATUSES: ProductStatus[] = [
  "discovery",
  "active",
  "maintenance",
  "sunset",
];

export const RISK_LEVELS: RiskLevel[] = ["low", "medium", "high"];

export const PRIORITIES: Priority[] = ["low", "medium", "high", "critical"];

export const DEPENDENCY_TYPES: DependencyType[] = [
  "depends_on",
  "blocks",
  "relates_to",
];

export const CRITICALITIES: Criticality[] = ["low", "medium", "high"];

/** A curated palette for new products. */
export const PRODUCT_COLORS = [
  "#6366f1", // indigo
  "#0ea5e9", // sky
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ef4444", // red
  "#8b5cf6", // violet
  "#ec4899", // pink
  "#14b8a6", // teal
];
