"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  ConfidenceBadge,
  CrossProductBadge,
  DependencyTypeBadge,
  PriorityBadge,
  RiskBadge,
  StatusBadge,
} from "@/components/roadmap/badges";
import {
  createDependency,
  deleteDependency,
} from "@/lib/actions/dependencies";
import { deleteIncrement } from "@/lib/actions/increments";
import { computeIncrementWarnings } from "@/lib/domain/validation";
import { formatCurrency, valueCostScore } from "@/lib/domain/metrics";
import { formatDateShort } from "@/lib/domain/timeline";
import {
  CRITICALITIES,
  DEPENDENCY_TYPES,
  type Criticality,
  type DependencyType,
  type IncrementWithRelations,
} from "@/lib/domain/types";

export function IncrementDrawer({
  increment,
  allIncrements,
  open,
  onOpenChangeAction,
  onEditAction,
}: {
  increment: IncrementWithRelations | null;
  allIncrements: IncrementWithRelations[];
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
  onEditAction: (increment: IncrementWithRelations) => void;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const t = useTranslations("IncrementDrawer");
  const tw = useTranslations("Warnings");
  const tDepType = useTranslations("DependencyType");
  const tCriticality = useTranslations("Criticality");
  const tCommon = useTranslations("Common");

  // New-dependency form state
  const [depTarget, setDepTarget] = useState<string>("");
  const [depType, setDepType] = useState<DependencyType>("depends_on");
  const [depCriticality, setDepCriticality] = useState<Criticality>("medium");
  // Pending destructive action awaiting confirmation.
  const [confirmState, setConfirmState] = useState<
    { type: "increment" } | { type: "dependency"; id: string } | null
  >(null);

  if (!increment) return null;

  const warnings = computeIncrementWarnings(increment);
  const score = valueCostScore(increment.value, increment.cost);

  function performDelete() {
    if (!increment) return;
    startTransition(async () => {
      const res = await deleteIncrement(increment.id);
      if (res.ok) {
        toast.success(t("incrementDeleted"));
        setConfirmState(null);
        onOpenChangeAction(false);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleAddDependency() {
    if (!increment) return;
    if (!depTarget) {
      toast.error(t("pickTargetIncrement"));
      return;
    }
    startTransition(async () => {
      const res = await createDependency({
        sourceIncrementId: increment.id,
        targetIncrementId: depTarget,
        type: depType,
        criticality: depCriticality,
      });
      if (res.ok) {
        toast.success(t("dependencyAdded"));
        setDepTarget("");
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  function performRemoveDependency(id: string) {
    startTransition(async () => {
      const res = await deleteDependency(id);
      if (res.ok) {
        toast.success(t("dependencyRemoved"));
        setConfirmState(null);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleConfirm() {
    if (!confirmState) return;
    if (confirmState.type === "increment") performDelete();
    else performRemoveDependency(confirmState.id);
  }

  const targetOptions = allIncrements.filter((i) => i.id !== increment.id);

  return (
    <Sheet open={open} onOpenChange={onOpenChangeAction}>
      <SheetContent
        resizable
        storageKey="roadpack:increment-drawer-width"
        className="w-full gap-0 overflow-y-auto sm:max-w-xl"
      >
        <SheetHeader>
          <div className="flex items-center gap-2">
            <span
              className="size-3 rounded-full"
              style={{ backgroundColor: increment.productColor }}
            />
            <span className="text-sm text-muted-foreground">
              {increment.productName}
            </span>
          </div>
          <SheetTitle className="text-lg">{increment.title}</SheetTitle>
          <SheetDescription className="sr-only">
            {t("incrementDetails")}
          </SheetDescription>
          <div className="flex flex-wrap gap-1.5 pt-1">
            <StatusBadge status={increment.status} />
            <PriorityBadge priority={increment.priority} />
            <RiskBadge risk={increment.riskLevel} />
            <ConfidenceBadge confidence={increment.confidence} />
          </div>
        </SheetHeader>

        <div className="flex flex-col gap-5 px-4 pb-4">
          {warnings.length > 0 && (
            <div className="flex flex-col gap-1.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-400/25 dark:bg-amber-500/10 dark:text-amber-200">
              {warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <span>{tw(w.key, w.values)}</span>
                </div>
              ))}
            </div>
          )}

          {increment.description && (
            <Field label={t("description")}>
              <p className="text-sm whitespace-pre-wrap">
                {increment.description}
              </p>
            </Field>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("owner")}>{increment.owner || "—"}</Field>
            <Field label={t("timeline")}>
              {formatDateShort(increment.startDate)} →{" "}
              {formatDateShort(increment.endDate)}
            </Field>
            <Field label={t("progress")}>
              <div className="flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${increment.progress}%` }}
                  />
                </div>
                <span className="text-xs text-muted-foreground">
                  {increment.progress}%
                </span>
              </div>
            </Field>
            <Field label={t("effort")}>{t("effortPts", { pts: increment.effort })}</Field>
            <Field label={t("value")}>
              {formatCurrency(increment.value, increment.currency)}
            </Field>
            <Field label={t("cost")}>
              {formatCurrency(increment.cost, increment.currency)}
            </Field>
            <Field label={t("valueCostScore")}>
              <span className="font-semibold">{score.toFixed(2)}</span>
            </Field>
            {increment.targetSegment && (
              <Field label={t("targetSegment")}>{increment.targetSegment}</Field>
            )}
          </div>

          {increment.businessGoal && (
            <Field label={t("businessGoal")}>
              <p className="text-sm">{increment.businessGoal}</p>
            </Field>
          )}

          {increment.tags.length > 0 && (
            <Field label={t("tags")}>
              <div className="flex flex-wrap gap-1.5">
                {increment.tags.map((tag) => (
                  <Badge key={tag} variant="secondary">
                    {tag}
                  </Badge>
                ))}
              </div>
            </Field>
          )}

          <Separator />

          {/* KPIs */}
          <Field label={t("kpis")}>
            {increment.kpis.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("noKpis")}</p>
            ) : (
              <div className="flex flex-col gap-2">
                {increment.kpis.map((kpi) => (
                  <div
                    key={kpi.id}
                    className="flex items-center justify-between rounded-md border px-3 py-2 text-sm"
                  >
                    <span className="font-medium">{kpi.label}</span>
                    <span className="text-muted-foreground">
                      {kpi.current || "—"} / {kpi.target || "—"} {kpi.unit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Field>

          <Separator />

          {/* Dependencies */}
          <Field label={t("dependenciesLabel")}>
            {increment.dependencies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("noOutgoingDependencies")}
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {increment.dependencies.map((dep) => (
                  <div
                    key={dep.id}
                    className="flex items-start justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="flex flex-col gap-1">
                      <span className="text-sm font-medium">
                        {dep.targetTitle}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {dep.targetProductName}
                      </span>
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        <DependencyTypeBadge type={dep.type} />
                        {dep.isCrossProduct && <CrossProductBadge />}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0"
                      disabled={isPending}
                      aria-label={tCommon("remove")}
                      onClick={() =>
                        setConfirmState({ type: "dependency", id: dep.id })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Incoming dependencies (read-only context) */}
            {increment.dependents.length > 0 && (
              <div className="mt-3">
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                  {t("dependedOnBy")}
                </p>
                <div className="flex flex-col gap-1.5">
                  {increment.dependents.map((dep) => (
                    <div
                      key={dep.id}
                      className="flex flex-wrap items-center gap-2 rounded-md border border-dashed px-3 py-1.5 text-sm"
                    >
                      <span>{dep.sourceTitle}</span>
                      <span className="text-xs text-muted-foreground">
                        ({dep.sourceProductName})
                      </span>
                      <span className="ml-auto flex items-center gap-1">
                        <DependencyTypeBadge type={dep.type} />
                        {dep.isCrossProduct && <CrossProductBadge />}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Add dependency */}
            <div className="mt-3 flex flex-col gap-2 rounded-md border bg-muted/30 p-3">
              <p className="text-xs font-medium">{t("addDependency")}</p>
              <Select value={depTarget} onValueChange={setDepTarget}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("targetIncrementPlaceholder")} />
                </SelectTrigger>
                <SelectContent>
                  {targetOptions.map((opt) => (
                    <SelectItem key={opt.id} value={opt.id}>
                      {opt.productName} — {opt.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="flex flex-1 flex-col gap-1">
                  <Label className="text-xs">{t("dependencyTypeLabel")}</Label>
                  <Select
                    value={depType}
                    onValueChange={(v) => setDepType(v as DependencyType)}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-label={t("dependencyTypeLabel")}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DEPENDENCY_TYPES.map((dt) => (
                        <SelectItem key={dt} value={dt}>
                          {tDepType(dt)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-1 flex-col gap-1">
                  <Label className="text-xs">
                    {t("dependencyCriticalityLabel")}
                  </Label>
                  <Select
                    value={depCriticality}
                    onValueChange={(v) => setDepCriticality(v as Criticality)}
                  >
                    <SelectTrigger
                      className="w-full"
                      aria-label={t("dependencyCriticalityLabel")}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CRITICALITIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {t("criticalityOption", { level: tCriticality(c) })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button
                size="sm"
                onClick={handleAddDependency}
                disabled={isPending}
              >
                <Plus className="size-4" />
                {t("addDependencyButton")}
              </Button>
            </div>
          </Field>

          {increment.notes && (
            <>
              <Separator />
              <Field label={t("notes")}>
                <p className="text-sm whitespace-pre-wrap">{increment.notes}</p>
              </Field>
            </>
          )}
        </div>

        <SheetFooter className="flex-row gap-2 border-t">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => onEditAction(increment)}
          >
            {tCommon("edit")}
          </Button>
          <Button
            variant="outline"
            className="flex-1 text-destructive hover:text-destructive"
            onClick={() => setConfirmState({ type: "increment" })}
            disabled={isPending}
          >
            <Trash2 className="size-4" />
            {tCommon("delete")}
          </Button>
        </SheetFooter>
      </SheetContent>

      <ConfirmDialog
        open={confirmState !== null}
        onOpenChangeAction={(o) => !o && setConfirmState(null)}
        title={
          confirmState?.type === "dependency"
            ? t("removeDependencyConfirmTitle")
            : t("deleteConfirm", { title: increment.title })
        }
        description={
          confirmState?.type === "dependency"
            ? t("removeDependencyConfirmBody")
            : undefined
        }
        confirmLabel={
          confirmState?.type === "dependency"
            ? tCommon("remove")
            : tCommon("delete")
        }
        onConfirmAction={handleConfirm}
        pending={isPending}
      />
    </Sheet>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="text-sm">{children}</div>
    </div>
  );
}
