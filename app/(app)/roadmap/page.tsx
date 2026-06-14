import { AlertTriangle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { SummaryCards } from "@/components/roadmap/summary-cards";
import { RoadmapView } from "@/components/roadmap/roadmap-view";
import type { FilterOptions } from "@/components/roadmap/filters";
import { computeMetrics } from "@/lib/domain/metrics";
import { getRoadmapData } from "@/lib/queries";
import type { IncrementWithRelations } from "@/lib/domain/types";

type SearchParams = {
  product?: string;
  status?: string;
  owner?: string;
  risk?: string;
  tag?: string;
};

function applyFilters(
  increments: IncrementWithRelations[],
  f: SearchParams,
): IncrementWithRelations[] {
  return increments.filter((inc) => {
    if (f.product && inc.productId !== f.product) return false;
    if (f.status && inc.status !== f.status) return false;
    if (f.owner && inc.owner !== f.owner) return false;
    if (f.risk && inc.riskLevel !== f.risk) return false;
    if (f.tag && !inc.tags.includes(f.tag)) return false;
    return true;
  });
}

export default async function RoadmapPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const filters = await searchParams;
  const t = await getTranslations("RoadmapPage");

  let data;
  try {
    data = await getRoadmapData();
  } catch {
    return <SetupNotice />;
  }

  const activeProducts = data.products.filter((p) => !p.archived);
  const allIncrements = data.increments.filter((inc) =>
    activeProducts.some((p) => p.id === inc.productId),
  );
  const visibleIncrements = applyFilters(allIncrements, filters);

  const metrics = computeMetrics(
    activeProducts,
    visibleIncrements,
    visibleIncrements.flatMap((i) => i.dependencies),
  );

  const owners = Array.from(
    new Set(allIncrements.map((i) => i.owner).filter(Boolean)),
  ).sort();
  const tags = Array.from(
    new Set(allIncrements.flatMap((i) => i.tags)),
  ).sort();

  const filterOptions: FilterOptions = {
    products: activeProducts,
    owners,
    tags,
  };

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </div>

      <SummaryCards metrics={metrics} />

      <RoadmapView
        products={activeProducts}
        visibleIncrements={visibleIncrements}
        allIncrements={allIncrements}
        filterOptions={filterOptions}
      />
    </div>
  );
}

async function SetupNotice() {
  const t = await getTranslations("RoadmapPage");
  return (
    <div className="mx-auto mt-10 max-w-lg rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-900 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-100">
      <div className="flex items-center gap-2 font-semibold">
        <AlertTriangle className="size-5" />
        {t("dbUnreachableTitle")}
      </div>
      <p className="mt-2 text-sm">
        {t.rich("dbUnreachableBody", {
          dbUrl: () => (
            <code className="rounded bg-amber-100 px-1">DATABASE_URL</code>
          ),
          envFile: () => (
            <code className="rounded bg-amber-100 px-1">.env</code>
          ),
        })}
      </p>
      <pre className="mt-3 rounded-md bg-amber-100 p-3 text-xs">
        pnpm db:push{"\n"}pnpm db:seed
      </pre>
    </div>
  );
}
