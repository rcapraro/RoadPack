"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Check, Languages } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LOCALES, LOCALE_LABELS, type Locale } from "@/i18n/config";
import { setUserLocale } from "@/i18n/locale";

export function LanguageToggle() {
  const t = useTranslations("LanguageToggle");
  const active = useLocale();
  const [pending, startTransition] = useTransition();

  function change(locale: Locale) {
    if (locale === active) return;
    // The server action rewrites the locale cookie; completing it inside a
    // transition triggers Next to refetch the current route with the new
    // messages, so the whole UI re-renders translated.
    startTransition(() => {
      void setUserLocale(locale);
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("label")}
          disabled={pending}
        >
          <Languages className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {LOCALES.map((locale) => (
          <DropdownMenuItem
            key={locale}
            onClick={() => change(locale)}
            className="flex items-center justify-between gap-4"
          >
            {LOCALE_LABELS[locale]}
            {locale === active && <Check className="size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
