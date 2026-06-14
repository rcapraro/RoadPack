"use client";

import { useTranslations } from "next-intl";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

/**
 * Themed confirmation dialog for destructive actions. Replaces the native
 * window.confirm() so confirmations are styled, translatable and consistent
 * across the app (increment / product / dependency deletion).
 */
export function ConfirmDialog({
  open,
  onOpenChangeAction,
  title,
  description,
  confirmLabel,
  onConfirmAction,
  pending,
}: {
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  onConfirmAction: () => void;
  pending?: boolean;
}) {
  const tCommon = useTranslations("Common");
  return (
    <Dialog open={open} onOpenChange={onOpenChangeAction}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChangeAction(false)}
            disabled={pending}
          >
            {tCommon("cancel")}
          </Button>
          <Button variant="destructive" onClick={onConfirmAction} disabled={pending}>
            {confirmLabel ?? tCommon("delete")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
