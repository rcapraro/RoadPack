"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { INCREMENT_STATUSES, RISK_LEVELS, type Product } from "@/lib/domain/types";

const ALL = "__all__";

export type FilterOptions = {
  products: Product[];
  owners: string[];
  tags: string[];
};

export function Filters({ options }: { options: FilterOptions }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("Filters");
  const tStatus = useTranslations("Status");
  const tRisk = useTranslations("Risk");

  const current = {
    product: searchParams.get("product") ?? ALL,
    status: searchParams.get("status") ?? ALL,
    owner: searchParams.get("owner") ?? ALL,
    risk: searchParams.get("risk") ?? ALL,
    tag: searchParams.get("tag") ?? ALL,
  };

  const hasFilters = Object.values(current).some((v) => v !== ALL);

  function update(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === ALL) params.delete(key);
    else params.set(key, value);
    router.push(`/roadmap?${params.toString()}`, { scroll: false });
  }

  function clearAll() {
    const params = new URLSearchParams(searchParams.toString());
    for (const k of ["product", "status", "owner", "risk", "tag"])
      params.delete(k);
    router.push(`/roadmap?${params.toString()}`, { scroll: false });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterSelect
        label={t("product")}
        allLabel={t("allProducts")}
        value={current.product}
        onChange={(v) => update("product", v)}
        items={options.products.map((p) => ({ value: p.id, label: p.name }))}
      />
      <FilterSelect
        label={t("status")}
        allLabel={t("allStatuses")}
        value={current.status}
        onChange={(v) => update("status", v)}
        items={INCREMENT_STATUSES.map((s) => ({
          value: s,
          label: tStatus(s),
        }))}
      />
      <FilterSelect
        label={t("owner")}
        allLabel={t("allOwners")}
        value={current.owner}
        onChange={(v) => update("owner", v)}
        items={options.owners.map((o) => ({ value: o, label: o }))}
      />
      <FilterSelect
        label={t("risk")}
        allLabel={t("allRisks")}
        value={current.risk}
        onChange={(v) => update("risk", v)}
        items={RISK_LEVELS.map((r) => ({ value: r, label: tRisk(r) }))}
      />
      <FilterSelect
        label={t("tag")}
        allLabel={t("allTags")}
        value={current.tag}
        onChange={(v) => update("tag", v)}
        items={options.tags.map((t) => ({ value: t, label: t }))}
      />
      {hasFilters && (
        <Button variant="ghost" size="sm" onClick={clearAll}>
          <X className="size-4" />
          {t("clear")}
        </Button>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  allLabel,
  value,
  onChange,
  items,
}: {
  label: string;
  allLabel: string;
  value: string;
  onChange: (value: string) => void;
  items: { value: string; label: string }[];
}) {
  const t = useTranslations("Filters");

  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="min-w-[130px]">
        <SelectValue placeholder={label}>
          {value === ALL ? (
            <span className="text-muted-foreground">
              {t("allSummary", { label })}
            </span>
          ) : (
            t("selectedSummary", {
              label,
              value: items.find((i) => i.value === value)?.label ?? value,
            })
          )}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
