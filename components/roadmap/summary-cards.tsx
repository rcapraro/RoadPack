import {
  AlertTriangle,
  Boxes,
  Coins,
  GitBranch,
  Layers,
  TrendingUp,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { Card } from "@/components/ui/card";
import { type IncrementStatus } from "@/lib/domain/types";
import { formatCurrency, type RoadmapMetrics } from "@/lib/domain/metrics";
import { cn } from "@/lib/utils";

function Metric({
  icon,
  label,
  value,
  hint,
  tone,
  valueClassName,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint?: string;
  tone?: "default" | "warning";
  valueClassName?: string;
}) {
  return (
    <Card className="gap-0 p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground",
            tone === "warning" &&
              "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
          )}
        >
          {icon}
        </span>
        <span className="truncate">{label}</span>
      </div>
      <div
        className={cn(
          "mt-2 text-2xl font-semibold tracking-tight tabular-nums",
          valueClassName,
        )}
      >
        {value}
      </div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </Card>
  );
}

export function SummaryCards({ metrics }: { metrics: RoadmapMetrics }) {
  const t = useTranslations("SummaryCards");
  const tStatus = useTranslations("Status");
  const statusOrder: IncrementStatus[] = [
    "planned",
    "in_progress",
    "blocked",
    "done",
    "cancelled",
  ];

  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <Metric
        icon={<Boxes className="size-3.5" />}
        label={t("products")}
        value={String(metrics.productCount)}
      />
      <Metric
        icon={<Layers className="size-3.5" />}
        label={t("increments")}
        value={String(metrics.incrementCount)}
      />
      <Metric
        icon={<AlertTriangle className="size-3.5" />}
        label={t("delayedBlocked")}
        value={String(metrics.delayedCount)}
        tone={metrics.delayedCount > 0 ? "warning" : "default"}
      />
      <Metric
        icon={<GitBranch className="size-3.5" />}
        label={t("blockingDeps")}
        value={String(metrics.blockingDependencyCount)}
      />
      <Metric
        icon={<Coins className="size-3.5" />}
        label={t("valueCost")}
        value={`${formatCurrency(metrics.totalValue)} / ${formatCurrency(metrics.totalCost)}`}
        hint={t("totalAcrossRoadmap")}
        valueClassName="text-base leading-tight break-words sm:text-lg"
      />
      <Metric
        icon={<TrendingUp className="size-3.5" />}
        label={t("valueCostRatio")}
        value={metrics.valueCostRatio.toFixed(2)}
        hint={t("higherIsBetter")}
      />

      <Card className="col-span-2 gap-0 p-4 md:col-span-3 xl:col-span-6">
        <div className="text-xs font-medium text-muted-foreground">
          {t("incrementsByStatus")}
        </div>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {statusOrder.map((s) => (
            <span key={s} className="flex items-center gap-1.5">
              <span className="font-semibold">{metrics.statusCounts[s]}</span>
              <span className="text-muted-foreground">{tStatus(s)}</span>
            </span>
          ))}
        </div>
      </Card>
    </div>
  );
}
