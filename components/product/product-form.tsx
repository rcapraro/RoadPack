"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { createProduct, updateProduct } from "@/lib/actions/products";
import {
  PRODUCT_COLORS,
  PRODUCT_STATUSES,
  type Product,
} from "@/lib/domain/types";
import { cn } from "@/lib/utils";

export function ProductForm({
  open,
  onOpenChangeAction,
  product,
}: {
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
  product: Product | null;
}) {
  const t = useTranslations("ProductForm");
  const tStatus = useTranslations("ProductStatus");
  const tValidation = useTranslations("Validation");
  // Defensive: fall back to the raw key if a constraint lacks a message key,
  // rather than crashing with MISSING_MESSAGE.
  const tvSafe = (key: string) =>
    tValidation.has(key) ? tValidation(key) : key;
  const tCommon = useTranslations("Common");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [color, setColor] = useState(PRODUCT_COLORS[0]);
  const [owner, setOwner] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<string>("active");
  const [strategicHorizon, setStrategicHorizon] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Re-initialise on (re)open for a different product — adjust state during
  // render (guarded) instead of a synchronising effect.
  const openKey = open ? (product?.id ?? "new") : "closed";
  const [lastKey, setLastKey] = useState(openKey);
  if (openKey !== lastKey) {
    setLastKey(openKey);
    if (open) {
      setErrors({});
      setName(product?.name ?? "");
      setColor(product?.color ?? PRODUCT_COLORS[0]);
      setOwner(product?.owner ?? "");
      setDescription(product?.description ?? "");
      setStatus(product?.status ?? "active");
      setStrategicHorizon(product?.strategicHorizon ?? "");
    }
  }

  function handleSubmit() {
    const payload = {
      name,
      color,
      owner,
      description,
      status,
      strategicHorizon,
    };
    startTransition(async () => {
      const res = product
        ? await updateProduct(product.id, payload)
        : await createProduct(payload);
      if (res.ok) {
        toast.success(product ? t("updated") : t("created"));
        onOpenChangeAction(false);
        router.refresh();
      } else {
        setErrors(res.fieldErrors ?? {});
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChangeAction}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{product ? t("editTitle") : t("newTitle")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t("nameLabel")}</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
            {errors.name && (
              <span className="text-xs text-destructive">
                {tvSafe(errors.name)}
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t("colorLabel")}</Label>
            <div className="flex flex-wrap gap-2">
              {PRODUCT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "size-7 rounded-full border-2 transition-transform",
                    color === c
                      ? "scale-110 border-foreground"
                      : "border-transparent",
                  )}
                  style={{ backgroundColor: c }}
                  aria-label={c}
                />
              ))}
            </div>
            {errors.color && (
              <span className="text-xs text-destructive">
                {tvSafe(errors.color)}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t("ownerLabel")}</Label>
              <Input value={owner} onChange={(e) => setOwner(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t("statusLabel")}</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {tStatus(s)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t("strategicHorizonLabel")}</Label>
            <Input
              value={strategicHorizon}
              onChange={(e) => setStrategicHorizon(e.target.value)}
              placeholder={t("strategicHorizonPlaceholder")}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label className="text-xs">{t("descriptionLabel")}</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChangeAction(false)}
            disabled={isPending}
          >
            {tCommon("cancel")}
          </Button>
          <Button onClick={handleSubmit} disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                {tCommon("loading")}
              </>
            ) : product ? (
              t("saveChanges")
            ) : (
              t("createProduct")
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
