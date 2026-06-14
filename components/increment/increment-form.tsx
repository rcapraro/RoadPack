"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createIncrement, updateIncrement } from "@/lib/actions/increments";
import {
  INCREMENT_STATUSES,
  PRIORITIES,
  RISK_LEVELS,
  type IncrementWithRelations,
  type Product,
} from "@/lib/domain/types";

type KpiRow = { label: string; target: string; current: string; unit: string };

type FormState = {
  productId: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  status: string;
  value: string;
  cost: string;
  currency: string;
  owner: string;
  confidence: string;
  riskLevel: string;
  priority: string;
  effort: string;
  progress: string;
  tags: string;
  targetSegment: string;
  businessGoal: string;
  notes: string;
  kpis: KpiRow[];
};

function emptyState(
  defaultProductId: string,
  startDate = "",
  endDate = "",
): FormState {
  return {
    productId: defaultProductId,
    title: "",
    description: "",
    startDate,
    endDate,
    status: "planned",
    value: "0",
    cost: "0",
    currency: "EUR",
    owner: "",
    confidence: "70",
    riskLevel: "medium",
    priority: "medium",
    effort: "0",
    progress: "0",
    tags: "",
    targetSegment: "",
    businessGoal: "",
    notes: "",
    kpis: [],
  };
}

function fromIncrement(inc: IncrementWithRelations): FormState {
  return {
    productId: inc.productId,
    title: inc.title,
    description: inc.description,
    startDate: inc.startDate,
    endDate: inc.endDate,
    status: inc.status,
    value: String(inc.value),
    cost: String(inc.cost),
    currency: inc.currency,
    owner: inc.owner,
    confidence: String(inc.confidence),
    riskLevel: inc.riskLevel,
    priority: inc.priority,
    effort: String(inc.effort),
    progress: String(inc.progress),
    tags: inc.tags.join(", "),
    targetSegment: inc.targetSegment,
    businessGoal: inc.businessGoal,
    notes: inc.notes,
    kpis: inc.kpis.map((k) => ({
      label: k.label,
      target: k.target,
      current: k.current,
      unit: k.unit,
    })),
  };
}

export function IncrementForm({
  open,
  onOpenChangeAction,
  products,
  increment,
  defaultProductId,
  defaultStartDate,
  defaultEndDate,
}: {
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
  products: Product[];
  increment: IncrementWithRelations | null;
  defaultProductId?: string;
  defaultStartDate?: string;
  defaultEndDate?: string;
}) {
  const t = useTranslations("IncrementForm");
  const tCommon = useTranslations("Common");
  const tStatus = useTranslations("Status");
  const tPriority = useTranslations("Priority");
  const tRisk = useTranslations("Risk");
  const tv = useTranslations("Validation");
  // Defensive: a constraint without a custom message key would otherwise feed
  // Zod's raw English string into t() and break the field error UI. Fall back
  // to the raw value when no translation exists.
  const tvSafe = (key: string) => (tv.has(key) ? tv(key) : key);
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [state, setState] = useState<FormState>(emptyState(""));
  const [errors, setErrors] = useState<Record<string, string>>({});
  // KPI rows that have content but no label, flagged on submit so they are not
  // silently dropped (see handleSubmit).
  const [kpiErrors, setKpiErrors] = useState<Record<number, boolean>>({});

  // Re-initialise the form whenever it (re)opens for a different entity.
  // Adjusting state during render (guarded) is the React-endorsed alternative
  // to a synchronising effect.
  const openKey = open
    ? (increment?.id ??
      `new:${defaultProductId ?? ""}:${defaultStartDate ?? ""}:${defaultEndDate ?? ""}`)
    : "closed";
  const [lastKey, setLastKey] = useState(openKey);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    if (open) {
      setState(
        increment
          ? fromIncrement(increment)
          : emptyState(
              defaultProductId || products[0]?.id || "",
              defaultStartDate,
              defaultEndDate,
            ),
      );
      setErrors({});
      setKpiErrors({});
    }
  }

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setState((s) => ({ ...s, [key]: value }));
  }

  function addKpi() {
    setState((s) => ({
      ...s,
      kpis: [...s.kpis, { label: "", target: "", current: "", unit: "" }],
    }));
  }

  function updateKpi(index: number, patch: Partial<KpiRow>) {
    setState((s) => ({
      ...s,
      kpis: s.kpis.map((k, i) => (i === index ? { ...k, ...patch } : k)),
    }));
    // Clear a pending "needs a label" flag as soon as the user edits the row.
    setKpiErrors((e) => {
      if (!e[index]) return e;
      const next = { ...e };
      delete next[index];
      return next;
    });
  }

  function removeKpi(index: number) {
    setState((s) => ({ ...s, kpis: s.kpis.filter((_, i) => i !== index) }));
  }

  function handleSubmit() {
    // A KPI row with content but no label would be silently dropped by the
    // filter below. Flag those rows and block submit so the user notices.
    const partialKpis = state.kpis
      .map((k, i) => ({ k, i }))
      .filter(
        ({ k }) =>
          k.label.trim().length === 0 &&
          (k.target.trim() || k.current.trim() || k.unit.trim()).length > 0,
      );
    if (partialKpis.length > 0) {
      setKpiErrors(Object.fromEntries(partialKpis.map(({ i }) => [i, true])));
      toast.error(t("kpiIncompleteRow"));
      return;
    }

    const payload = {
      productId: state.productId,
      title: state.title,
      description: state.description,
      startDate: state.startDate,
      endDate: state.endDate,
      status: state.status,
      value: Number(state.value) || 0,
      cost: Number(state.cost) || 0,
      currency: state.currency || "EUR",
      owner: state.owner,
      confidence: Number(state.confidence) || 0,
      riskLevel: state.riskLevel,
      priority: state.priority,
      effort: Number(state.effort) || 0,
      progress: Number(state.progress) || 0,
      tags: state.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      targetSegment: state.targetSegment,
      businessGoal: state.businessGoal,
      notes: state.notes,
      kpis: state.kpis.filter((k) => k.label.trim().length > 0),
    };

    startTransition(async () => {
      const res = increment
        ? await updateIncrement(increment.id, payload)
        : await createIncrement(payload);
      if (res.ok) {
        toast.success(
          increment ? t("toastUpdated") : t("toastCreated"),
        );
        onOpenChangeAction(false);
        router.refresh();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChangeAction}>
      <SheetContent
        resizable
        storageKey="roadpack:increment-form-width"
        className="w-full gap-0 overflow-y-auto sm:max-w-2xl"
      >
        <SheetHeader>
          <SheetTitle>
            {increment ? t("titleEdit") : t("titleNew")}
          </SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>

        <div className="grid grid-cols-1 gap-4 px-4 pb-4 sm:grid-cols-2">
          <FieldWrap
            label={t("fieldProduct")}
            className="col-span-2"
            error={errors.productId ? tvSafe(errors.productId) : undefined}
          >
            <Select
              value={state.productId}
              onValueChange={(v) => set("productId", v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder={t("placeholderProduct")} />
              </SelectTrigger>
              <SelectContent>
                {products.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldWrap>

          <FieldWrap
            label={t("fieldTitle")}
            className="col-span-2"
            error={errors.title ? tvSafe(errors.title) : undefined}
          >
            <Input
              value={state.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder={t("placeholderTitle")}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldDescription")}
            className="col-span-2"
            error={errors.description ? tvSafe(errors.description) : undefined}
          >
            <Textarea
              value={state.description}
              onChange={(e) => set("description", e.target.value)}
              rows={3}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldStartDate")}
            error={errors.startDate ? tvSafe(errors.startDate) : undefined}
          >
            <Input
              type="date"
              value={state.startDate}
              onChange={(e) => set("startDate", e.target.value)}
            />
          </FieldWrap>
          <FieldWrap
            label={t("fieldEndDate")}
            error={errors.endDate ? tvSafe(errors.endDate) : undefined}
          >
            <Input
              type="date"
              value={state.endDate}
              onChange={(e) => set("endDate", e.target.value)}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldStatus")}
            error={errors.status ? tvSafe(errors.status) : undefined}
          >
            <Select value={state.status} onValueChange={(v) => set("status", v)}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INCREMENT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {tStatus(s)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldWrap>
          <FieldWrap
            label={t("fieldOwner")}
            error={errors.owner ? tvSafe(errors.owner) : undefined}
          >
            <Input
              value={state.owner}
              onChange={(e) => set("owner", e.target.value)}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldPriority")}
            error={errors.priority ? tvSafe(errors.priority) : undefined}
          >
            <Select
              value={state.priority}
              onValueChange={(v) => set("priority", v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITIES.map((p) => (
                  <SelectItem key={p} value={p}>
                    {tPriority(p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldWrap>
          <FieldWrap
            label={t("fieldRiskLevel")}
            error={errors.riskLevel ? tvSafe(errors.riskLevel) : undefined}
          >
            <Select
              value={state.riskLevel}
              onValueChange={(v) => set("riskLevel", v)}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RISK_LEVELS.map((r) => (
                  <SelectItem key={r} value={r}>
                    {tRisk(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldWrap>

          <FieldWrap
            label={t("fieldValue")}
            error={errors.value ? tvSafe(errors.value) : undefined}
          >
            <Input
              type="number"
              value={state.value}
              onChange={(e) => set("value", e.target.value)}
            />
          </FieldWrap>
          <FieldWrap
            label={t("fieldCost")}
            error={errors.cost ? tvSafe(errors.cost) : undefined}
          >
            <Input
              type="number"
              value={state.cost}
              onChange={(e) => set("cost", e.target.value)}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldCurrency")}
            error={errors.currency ? tvSafe(errors.currency) : undefined}
          >
            <Input
              value={state.currency}
              onChange={(e) => set("currency", e.target.value)}
            />
          </FieldWrap>
          <FieldWrap
            label={t("fieldEffort")}
            error={errors.effort ? tvSafe(errors.effort) : undefined}
          >
            <Input
              type="number"
              value={state.effort}
              onChange={(e) => set("effort", e.target.value)}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldConfidence")}
            error={errors.confidence ? tvSafe(errors.confidence) : undefined}
          >
            <Input
              type="number"
              min={0}
              max={100}
              value={state.confidence}
              onChange={(e) => set("confidence", e.target.value)}
            />
          </FieldWrap>
          <FieldWrap
            label={t("fieldProgress")}
            error={errors.progress ? tvSafe(errors.progress) : undefined}
          >
            <Input
              type="number"
              min={0}
              max={100}
              value={state.progress}
              onChange={(e) => set("progress", e.target.value)}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldTags")}
            className="col-span-2"
            error={errors.tags ? tvSafe(errors.tags) : undefined}
          >
            <Input
              value={state.tags}
              onChange={(e) => set("tags", e.target.value)}
              placeholder={t("placeholderTags")}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldTargetSegment")}
            error={errors.targetSegment ? tvSafe(errors.targetSegment) : undefined}
          >
            <Input
              value={state.targetSegment}
              onChange={(e) => set("targetSegment", e.target.value)}
            />
          </FieldWrap>
          <FieldWrap
            label={t("fieldBusinessGoal")}
            error={errors.businessGoal ? tvSafe(errors.businessGoal) : undefined}
          >
            <Input
              value={state.businessGoal}
              onChange={(e) => set("businessGoal", e.target.value)}
            />
          </FieldWrap>

          <FieldWrap
            label={t("fieldNotes")}
            className="col-span-2"
            error={errors.notes ? tvSafe(errors.notes) : undefined}
          >
            <Textarea
              value={state.notes}
              onChange={(e) => set("notes", e.target.value)}
              rows={2}
            />
          </FieldWrap>

          {/* KPIs */}
          <div className="col-span-2 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>{t("kpisLabel")}</Label>
              <Button type="button" variant="ghost" size="sm" onClick={addKpi}>
                <Plus className="size-4" />
                {t("addKpi")}
              </Button>
            </div>
            {state.kpis.map((kpi, i) => (
              <div key={i} className="flex flex-col gap-1">
                <div className="flex items-end gap-2">
                  <div className="grid flex-1 grid-cols-2 gap-2 sm:grid-cols-4">
                    <Input
                      placeholder={t("kpiLabel")}
                      value={kpi.label}
                      aria-invalid={kpiErrors[i] || undefined}
                      onChange={(e) => updateKpi(i, { label: e.target.value })}
                    />
                    <Input
                      placeholder={t("kpiCurrent")}
                      value={kpi.current}
                      onChange={(e) => updateKpi(i, { current: e.target.value })}
                    />
                    <Input
                      placeholder={t("kpiTarget")}
                      value={kpi.target}
                      onChange={(e) => updateKpi(i, { target: e.target.value })}
                    />
                    <Input
                      placeholder={t("kpiUnit")}
                      value={kpi.unit}
                      onChange={(e) => updateKpi(i, { unit: e.target.value })}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeKpi(i)}
                    aria-label={tCommon("remove")}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                {kpiErrors[i] && (
                  <span className="text-xs text-destructive">
                    {tv("kpiLabelRequired")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <SheetFooter className="flex-row gap-2 border-t">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChangeAction(false)}
            disabled={isPending}
          >
            {tCommon("cancel")}
          </Button>
          <Button
            className="flex-1"
            onClick={handleSubmit}
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {tCommon("loading")}
              </>
            ) : increment ? (
              t("submitSave")
            ) : (
              t("submitCreate")
            )}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function FieldWrap({
  label,
  error,
  className,
  children,
}: {
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Label className="text-xs">{label}</Label>
      {children}
      {error && <span className="text-xs text-destructive">{error}</span>}
    </div>
  );
}
