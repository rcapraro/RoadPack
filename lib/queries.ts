import { unstable_cache } from "next/cache";
import { asc } from "drizzle-orm";

import { db } from "@/lib/db";
import { dependencies, increments, kpis, products } from "@/lib/db/schema";
import type {
  IncrementWithRelations,
  ResolvedDependency,
  RoadmapData,
} from "@/lib/domain/types";

/**
 * Cache tag for the roadmap aggregate. Mutations that touch products,
 * increments, KPIs or dependencies must call `revalidateTag(ROADMAP_TAG)`
 * so the next read rebuilds the cache instead of serving stale data.
 */
export const ROADMAP_TAG = "roadmap";

/**
 * Loads the full roadmap aggregate in a few flat queries, then stitches
 * relations together in memory. This keeps the data layer simple and avoids
 * N+1 round trips on Neon.
 *
 * The result is cached across requests and invalidated by tag on mutation,
 * so repeated renders (dev Fast Refresh bursts, prod traffic) don't re-hit
 * Neon every time. Filtering is applied in memory by the caller, so caching
 * the full dataset is safe regardless of the active filters.
 */
export const getRoadmapData = unstable_cache(
  loadRoadmapData,
  ["roadmap-data"],
  { tags: [ROADMAP_TAG], revalidate: 3600 },
);

async function loadRoadmapData(): Promise<RoadmapData> {
  const [productRows, incrementRows, kpiRows, dependencyRows] =
    await Promise.all([
      db.select().from(products).orderBy(asc(products.name)),
      db.select().from(increments).orderBy(asc(increments.startDate)),
      db.select().from(kpis),
      db.select().from(dependencies),
    ]);

  const productById = new Map(productRows.map((p) => [p.id, p]));
  const incrementById = new Map(incrementRows.map((i) => [i.id, i]));

  // Resolve dependency edges with endpoint metadata.
  const resolved: ResolvedDependency[] = dependencyRows
    .map((dep) => {
      const source = incrementById.get(dep.sourceIncrementId);
      const target = incrementById.get(dep.targetIncrementId);
      if (!source || !target) return null;
      return {
        ...dep,
        sourceTitle: source.title,
        sourceProductId: source.productId,
        sourceProductName: productById.get(source.productId)?.name ?? "",
        sourceStartDate: source.startDate,
        sourceEndDate: source.endDate,
        targetTitle: target.title,
        targetProductId: target.productId,
        targetProductName: productById.get(target.productId)?.name ?? "",
        targetStartDate: target.startDate,
        targetEndDate: target.endDate,
        isCrossProduct: source.productId !== target.productId,
      } satisfies ResolvedDependency;
    })
    .filter((d): d is ResolvedDependency => d !== null);

  const kpisByIncrement = new Map<string, typeof kpiRows>();
  for (const kpi of kpiRows) {
    const list = kpisByIncrement.get(kpi.incrementId) ?? [];
    list.push(kpi);
    kpisByIncrement.set(kpi.incrementId, list);
  }

  const outgoingByIncrement = new Map<string, ResolvedDependency[]>();
  const incomingByIncrement = new Map<string, ResolvedDependency[]>();
  for (const dep of resolved) {
    const out = outgoingByIncrement.get(dep.sourceIncrementId) ?? [];
    out.push(dep);
    outgoingByIncrement.set(dep.sourceIncrementId, out);

    const inc = incomingByIncrement.get(dep.targetIncrementId) ?? [];
    inc.push(dep);
    incomingByIncrement.set(dep.targetIncrementId, inc);
  }

  const enrichedIncrements: IncrementWithRelations[] = incrementRows.map(
    (inc) => {
      const product = productById.get(inc.productId);
      return {
        ...inc,
        productName: product?.name ?? "",
        productColor: product?.color ?? "#6366f1",
        kpis: kpisByIncrement.get(inc.id) ?? [],
        dependencies: outgoingByIncrement.get(inc.id) ?? [],
        dependents: incomingByIncrement.get(inc.id) ?? [],
      };
    },
  );

  return {
    products: productRows,
    increments: enrichedIncrements,
    dependencies: resolved,
  };
}

/** Lightweight edge list for cycle detection in server actions. */
export async function listDependencyEdges() {
  return db
    .select({
      sourceIncrementId: dependencies.sourceIncrementId,
      targetIncrementId: dependencies.targetIncrementId,
      type: dependencies.type,
    })
    .from(dependencies);
}
