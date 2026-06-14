import type {
  IncrementStatus,
  IncrementWithRelations,
  Product,
  ResolvedDependency,
} from "./types";
import { computeIncrementWarnings } from "./validation";

export type RoadmapMetrics = {
  productCount: number;
  incrementCount: number;
  delayedCount: number;
  blockingDependencyCount: number;
  totalCost: number;
  totalValue: number;
  valueCostRatio: number;
  statusCounts: Record<IncrementStatus, number>;
};

/** Simple value / cost score. Guards against divide-by-zero. */
export function valueCostScore(value: number, cost: number): number {
  if (cost <= 0) return value > 0 ? value : 0;
  return value / cost;
}

export function isDelayed(increment: IncrementWithRelations): boolean {
  // An increment counts as delayed if it is blocked, or its schedule warnings
  // indicate it starts before a blocking dependency completes.
  if (increment.status === "blocked") return true;
  return computeIncrementWarnings(increment).some((w) => w.kind === "schedule");
}

export function computeMetrics(
  products: Product[],
  increments: IncrementWithRelations[],
  dependencies: ResolvedDependency[],
): RoadmapMetrics {
  const statusCounts: Record<IncrementStatus, number> = {
    planned: 0,
    in_progress: 0,
    blocked: 0,
    done: 0,
    cancelled: 0,
  };

  let totalCost = 0;
  let totalValue = 0;
  let delayedCount = 0;

  for (const inc of increments) {
    statusCounts[inc.status] += 1;
    totalCost += inc.cost;
    totalValue += inc.value;
    if (isDelayed(inc)) delayedCount += 1;
  }

  const blockingDependencyCount = dependencies.filter(
    (d) => d.type === "depends_on" || d.type === "blocks",
  ).length;

  return {
    productCount: products.filter((p) => !p.archived).length,
    incrementCount: increments.length,
    delayedCount,
    blockingDependencyCount,
    totalCost,
    totalValue,
    valueCostRatio: valueCostScore(totalValue, totalCost),
    statusCounts,
  };
}

const CURRENCY_FORMATTERS = new Map<string, Intl.NumberFormat>();

export function formatCurrency(amount: number, currency = "EUR"): string {
  let formatter = CURRENCY_FORMATTERS.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    });
    CURRENCY_FORMATTERS.set(currency, formatter);
  }
  return formatter.format(amount);
}
