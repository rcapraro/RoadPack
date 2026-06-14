"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarRange, Plus, Table2 } from "lucide-react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Filters, type FilterOptions } from "@/components/roadmap/filters";
import { GanttChart } from "@/components/roadmap/gantt-chart";
import { TableView } from "@/components/roadmap/table-view";
import { IncrementDrawer } from "@/components/increment/increment-drawer";
import { IncrementForm } from "@/components/increment/increment-form";
import { ProductForm } from "@/components/product/product-form";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  deleteIncrement,
  updateIncrementDates,
} from "@/lib/actions/increments";
import { deleteDependency } from "@/lib/actions/dependencies";
import { cn } from "@/lib/utils";
import {
  type IncrementWithRelations,
  type Product,
  type ResolvedDependency,
} from "@/lib/domain/types";

type CreateDefaults = {
  productId?: string;
  startDate?: string;
  endDate?: string;
};

type View = "timeline" | "table";

export function RoadmapView({
  products,
  visibleIncrements,
  allIncrements,
  filterOptions,
}: {
  products: Product[];
  visibleIncrements: IncrementWithRelations[];
  allIncrements: IncrementWithRelations[];
  filterOptions: FilterOptions;
}) {
  const t = useTranslations("RoadmapView");
  const tCommon = useTranslations("Common");
  const tDep = useTranslations("DependencyType");
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeProductFilter = searchParams.get("product") ?? undefined;
  const [, startTransition] = useTransition();
  const [view, setView] = useState<View>("timeline");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [incrementFormOpen, setIncrementFormOpen] = useState(false);
  const [editingIncrement, setEditingIncrement] =
    useState<IncrementWithRelations | null>(null);
  const [createDefaults, setCreateDefaults] = useState<CreateDefaults>({});
  const [productFormOpen, setProductFormOpen] = useState(false);
  // Edges behind a double-clicked arrow, queued for confirmed deletion. A
  // single arrow can stand for more than one edge (a depends_on and a blocks
  // that point the same way collapse into one line).
  const [depsToDelete, setDepsToDelete] = useState<ResolvedDependency[] | null>(
    null,
  );
  // Increment queued for confirmed deletion (Delete pressed on a selected bar).
  const [incToDelete, setIncToDelete] =
    useState<IncrementWithRelations | null>(null);

  const selected =
    allIncrements.find((i) => i.id === selectedId) ?? null;

  function openCreateIncrement(defaults: CreateDefaults = {}) {
    setEditingIncrement(null);
    setCreateDefaults(defaults);
    setIncrementFormOpen(true);
  }

  function openEditIncrement(inc: IncrementWithRelations) {
    setSelectedId(null);
    setEditingIncrement(inc);
    setIncrementFormOpen(true);
  }

  // Drag/resize persists optimistically: frappe-gantt already shows the new
  // position, so we DON'T router.refresh() on success (that full refetch was
  // the source of the perceived slowness). We only resync on failure.
  function handleUpdateDates(id: string, startDate: string, endDate: string) {
    startTransition(async () => {
      const res = await updateIncrementDates(id, startDate, endDate);
      if (!res.ok) {
        toast.error(res.error);
        router.refresh();
      }
    });
  }

  // Requested from the chart (arrow double-click, or select + Delete). The arrow
  // is drawn prerequisite (fromId) → dependent (toId). That maps back to a
  // `depends_on` edge (dependent depends on prerequisite) and/or a `blocks` edge
  // (prerequisite blocks dependent) — match both so the right row(s) are offered
  // for deletion.
  function handleRequestDeleteDependency(fromId: string, toId: string) {
    const matches = allIncrements
      .flatMap((i) => i.dependencies)
      .filter(
        (d) =>
          (d.type === "depends_on" &&
            d.sourceIncrementId === toId &&
            d.targetIncrementId === fromId) ||
          (d.type === "blocks" &&
            d.sourceIncrementId === fromId &&
            d.targetIncrementId === toId),
      );
    if (matches.length > 0) setDepsToDelete(matches);
  }

  function handleConfirmDeleteDependencies() {
    const deps = depsToDelete;
    if (!deps) return;
    setDepsToDelete(null);
    startTransition(async () => {
      const results = await Promise.all(
        deps.map((d) => deleteDependency(d.id)),
      );
      const failed = results.find((r) => !r.ok);
      if (failed && !failed.ok) {
        toast.error(failed.error);
      } else {
        toast.success(
          deps.length > 1
            ? t("dependenciesRemoved")
            : t("dependencyRemoved"),
        );
      }
      router.refresh();
    });
  }

  function handleRequestDeleteIncrement(id: string) {
    const inc = allIncrements.find((i) => i.id === id);
    if (inc) setIncToDelete(inc);
  }

  function handleConfirmDeleteIncrement() {
    const inc = incToDelete;
    if (!inc) return;
    setIncToDelete(null);
    startTransition(async () => {
      const res = await deleteIncrement(inc.id);
      if (!res.ok) {
        toast.error(res.error);
      } else {
        toast.success(t("incrementRemoved"));
      }
      router.refresh();
    });
  }

  const hasProducts = products.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Filters options={filterOptions} />
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border p-0.5">
            <ViewToggle
              active={view === "timeline"}
              onClick={() => setView("timeline")}
              icon={<CalendarRange className="size-4" />}
              label={t("timeline")}
            />
            <ViewToggle
              active={view === "table"}
              onClick={() => setView("table")}
              icon={<Table2 className="size-4" />}
              label={t("table")}
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setProductFormOpen(true)}
          >
            <Plus className="size-4" />
            {t("product")}
          </Button>
          <span
            title={!hasProducts ? t("addProductFirst") : undefined}
            className="inline-flex"
          >
            <Button
              size="sm"
              onClick={() => openCreateIncrement()}
              disabled={!hasProducts}
            >
              <Plus className="size-4" />
              {t("increment")}
            </Button>
          </span>
        </div>
      </div>

      {!hasProducts ? (
        <EmptyState onAddProduct={() => setProductFormOpen(true)} />
      ) : view === "timeline" ? (
        <GanttChart
          products={products}
          increments={visibleIncrements}
          onSelectAction={setSelectedId}
          onCreateAtAction={(productId, startDate, endDate) =>
            openCreateIncrement({ productId, startDate, endDate })
          }
          onUpdateDatesAction={handleUpdateDates}
          onDeleteDependencyAction={handleRequestDeleteDependency}
          onRequestDeleteIncrementAction={handleRequestDeleteIncrement}
          defaultCreateProductId={activeProductFilter}
        />
      ) : visibleIncrements.length === 0 ? (
        <div className="rounded-lg border bg-card p-10 text-center text-sm text-muted-foreground">
          {t("noIncrementsMatch")}
        </div>
      ) : (
        <TableView increments={visibleIncrements} onSelectAction={setSelectedId} />
      )}

      <IncrementDrawer
        increment={selected}
        allIncrements={allIncrements}
        open={selectedId !== null}
        onOpenChangeAction={(o) => !o && setSelectedId(null)}
        onEditAction={openEditIncrement}
      />

      <IncrementForm
        open={incrementFormOpen}
        onOpenChangeAction={setIncrementFormOpen}
        products={products}
        increment={editingIncrement}
        defaultProductId={createDefaults.productId}
        defaultStartDate={createDefaults.startDate}
        defaultEndDate={createDefaults.endDate}
      />

      <ProductForm
        open={productFormOpen}
        onOpenChangeAction={setProductFormOpen}
        product={null}
      />

      <Dialog
        open={depsToDelete !== null}
        onOpenChange={(o) => !o && setDepsToDelete(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {depsToDelete && depsToDelete.length > 1
                ? t("removeDependenciesTitle")
                : t("removeDependencyTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("removeDependencyDescription")}
            </DialogDescription>
          </DialogHeader>
          <ul className="flex flex-col gap-1.5 text-sm">
            {depsToDelete?.map((d) => (
              <li key={d.id} className="flex items-center gap-1.5">
                <span className="font-medium">{d.sourceTitle}</span>
                <span className="text-muted-foreground">
                  {tDep(d.type)}
                </span>
                <span className="font-medium">{d.targetTitle}</span>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDepsToDelete(null)}>
              {tCommon("cancel")}
            </Button>
            <Button
              variant="destructive"
              onClick={handleConfirmDeleteDependencies}
            >
              {tCommon("remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={incToDelete !== null}
        onOpenChangeAction={(o) => !o && setIncToDelete(null)}
        title={t("deleteIncrementTitle", { title: incToDelete?.title ?? "" })}
        description={t("deleteIncrementDescription")}
        onConfirmAction={handleConfirmDeleteIncrement}
      />
    </div>
  );
}

function ViewToggle({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={cn(
        "flex items-center gap-1.5 rounded px-2.5 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        active
          ? "bg-primary text-primary-foreground"
          : "text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function EmptyState({ onAddProduct }: { onAddProduct: () => void }) {
  const t = useTranslations("RoadmapView");
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed bg-card p-12 text-center">
      <p className="text-sm font-medium">{t("noProductsTitle")}</p>
      <p className="max-w-sm text-sm text-muted-foreground">
        {t("noProductsDescription")}
      </p>
      <Button onClick={onAddProduct}>
        <Plus className="size-4" />
        {t("addProduct")}
      </Button>
    </div>
  );
}
