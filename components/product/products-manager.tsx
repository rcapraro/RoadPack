"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ProductForm } from "@/components/product/product-form";
import {
  deleteProduct,
  setProductArchived,
} from "@/lib/actions/products";
import { type Product } from "@/lib/domain/types";

export function ProductsManager({
  products,
  incrementCounts,
}: {
  products: Product[];
  incrementCounts: Record<string, number>;
}) {
  const router = useRouter();
  const t = useTranslations("ProductsManager");
  const tStatus = useTranslations("ProductStatus");
  const tCommon = useTranslations("Common");
  const [isPending, startTransition] = useTransition();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [toDelete, setToDelete] = useState<Product | null>(null);

  function openCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setFormOpen(true);
  }

  function toggleArchive(product: Product) {
    startTransition(async () => {
      const res = await setProductArchived(product.id, !product.archived);
      if (res.ok) {
        toast.success(
          product.archived ? t("productRestored") : t("productArchived"),
        );
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  function performDelete() {
    if (!toDelete) return;
    startTransition(async () => {
      const res = await deleteProduct(toDelete.id);
      if (res.ok) {
        toast.success(t("productDeleted"));
        setToDelete(null);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  const deleteCount = toDelete ? (incrementCounts[toDelete.id] ?? 0) : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{t("title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("subtitle")}
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="size-4" />
          {t("addProduct")}
        </Button>
      </div>

      {products.length === 0 ? (
        <div className="rounded-lg border border-dashed bg-card p-12 text-center text-sm text-muted-foreground">
          {t("emptyState")}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <Card
              key={product.id}
              className="gap-3 p-4"
              style={{ borderLeft: `4px solid ${product.color}` }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className="size-3 rounded-full"
                    style={{ backgroundColor: product.color }}
                  />
                  <span className="font-semibold">{product.name}</span>
                </div>
                <div className="flex items-center gap-1">
                  {product.archived && (
                    <Badge variant="secondary">{t("archived")}</Badge>
                  )}
                  <Badge variant="outline">
                    {tStatus(product.status)}
                  </Badge>
                </div>
              </div>

              {product.description && (
                <p className="line-clamp-2 text-sm text-muted-foreground">
                  {product.description}
                </p>
              )}

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span>{t("owner", { owner: product.owner || "—" })}</span>
                <span>
                  {t("incrementCount", {
                    count: incrementCounts[product.id] ?? 0,
                  })}
                </span>
                {product.strategicHorizon && (
                  <span>{product.strategicHorizon}</span>
                )}
              </div>

              <div className="flex items-center gap-1 border-t pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => openEdit(product)}
                >
                  <Pencil className="size-4" />
                  {tCommon("edit")}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleArchive(product)}
                  disabled={isPending}
                >
                  {product.archived ? (
                    <>
                      <ArchiveRestore className="size-4" />
                      {t("restore")}
                    </>
                  ) : (
                    <>
                      <Archive className="size-4" />
                      {t("archive")}
                    </>
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto text-destructive hover:text-destructive"
                  onClick={() => setToDelete(product)}
                  disabled={isPending}
                  aria-label={tCommon("delete")}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <ProductForm
        open={formOpen}
        onOpenChangeAction={setFormOpen}
        product={editing}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChangeAction={(o) => !o && setToDelete(null)}
        title={
          toDelete
            ? deleteCount
              ? t("confirmDeleteWithIncrements", {
                  name: toDelete.name,
                  count: deleteCount,
                })
              : t("confirmDelete", { name: toDelete.name })
            : ""
        }
        onConfirmAction={performDelete}
        pending={isPending}
      />
    </div>
  );
}
