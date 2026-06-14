"use client";

import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations("ErrorPage");

  return (
    <div className="mx-auto mt-10 max-w-lg rounded-lg border border-destructive/30 bg-destructive/5 p-6">
      <div className="flex items-center gap-2 font-semibold text-destructive">
        <AlertTriangle className="size-5" />
        {t("title")}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {error.message || t("fallbackMessage")}
      </p>
      <Button className="mt-4" variant="outline" onClick={reset}>
        {t("tryAgain")}
      </Button>
    </div>
  );
}
