import { AlertTriangle, Link2 } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  type DependencyType,
  type IncrementStatus,
  type Priority,
  type RiskLevel,
} from "@/lib/domain/types";

const STATUS_STYLES: Record<IncrementStatus, string> = {
  planned:
    "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-400/25",
  in_progress:
    "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-400/25",
  blocked:
    "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/25",
  done: "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/25",
  cancelled:
    "bg-zinc-100 text-zinc-500 border-zinc-200 line-through dark:bg-zinc-500/15 dark:text-zinc-400 dark:border-zinc-400/25",
};

export function StatusBadge({ status }: { status: IncrementStatus }) {
  const t = useTranslations("Status");
  return (
    <Badge variant="outline" className={cn("font-medium", STATUS_STYLES[status])}>
      {t(status)}
    </Badge>
  );
}

const RISK_STYLES: Record<RiskLevel, string> = {
  low: "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-400/25",
  medium:
    "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25",
  high: "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/25",
};

export function RiskBadge({ risk }: { risk: RiskLevel }) {
  const t = useTranslations("Badges");
  const tRisk = useTranslations("Risk");
  return (
    <Badge variant="outline" className={cn("font-medium", RISK_STYLES[risk])}>
      {risk === "high" && <AlertTriangle className="size-3" />}
      {t("riskLabel", { level: tRisk(risk) })}
    </Badge>
  );
}

const PRIORITY_STYLES: Record<Priority, string> = {
  low: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-400/25",
  medium:
    "bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-400/25",
  high: "bg-orange-100 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-400/25",
  critical:
    "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/25",
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  const t = useTranslations("Priority");
  return (
    <Badge
      variant="outline"
      className={cn("font-medium", PRIORITY_STYLES[priority])}
    >
      {t(priority)}
    </Badge>
  );
}

export function ConfidenceBadge({ confidence }: { confidence: number }) {
  const t = useTranslations("Badges");
  const low = confidence < 50;
  return (
    <Badge
      variant="outline"
      className={cn(
        "font-medium",
        low
          ? "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-400/25"
          : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-400/25",
      )}
    >
      {t("confidence", { value: confidence })}
    </Badge>
  );
}

export function DependencyTypeBadge({ type }: { type: DependencyType }) {
  const styles: Record<DependencyType, string> = {
    depends_on:
      "bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-400/25",
    blocks:
      "bg-red-100 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-400/25",
    relates_to:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-500/15 dark:text-slate-300 dark:border-slate-400/25",
  };
  const t = useTranslations("DependencyType");
  return (
    <Badge variant="outline" className={cn("font-medium", styles[type])}>
      {t(type)}
    </Badge>
  );
}

export function CrossProductBadge() {
  const t = useTranslations("Badges");
  return (
    <Badge
      variant="outline"
      className="border-violet-200 bg-violet-100 font-medium text-violet-700 dark:border-violet-400/25 dark:bg-violet-500/15 dark:text-violet-300"
    >
      <Link2 className="size-3" />
      {t("crossProduct")}
    </Badge>
  );
}
