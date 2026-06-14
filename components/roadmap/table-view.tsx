"use client";

import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RiskBadge, StatusBadge } from "@/components/roadmap/badges";
import { formatCurrency } from "@/lib/domain/metrics";
import { formatDateShort } from "@/lib/domain/timeline";
import type { IncrementWithRelations } from "@/lib/domain/types";

export function TableView({
  increments,
  onSelectAction,
}: {
  increments: IncrementWithRelations[];
  onSelectAction: (incrementId: string) => void;
}) {
  const t = useTranslations("TableView");
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table className="min-w-[960px]">
        <TableHeader>
          <TableRow>
            <TableHead>{t("product")}</TableHead>
            <TableHead>{t("increment")}</TableHead>
            <TableHead>{t("status")}</TableHead>
            <TableHead>{t("start")}</TableHead>
            <TableHead>{t("end")}</TableHead>
            <TableHead>{t("owner")}</TableHead>
            <TableHead className="text-right">{t("value")}</TableHead>
            <TableHead className="text-right">{t("cost")}</TableHead>
            <TableHead>{t("risk")}</TableHead>
            <TableHead className="text-right">{t("confidence")}</TableHead>
            <TableHead className="text-right" title={t("depsTooltip")}>
              {t("deps")}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {increments.map((inc) => {
            const crossCount = inc.dependencies.filter(
              (d) => d.isCrossProduct,
            ).length;
            return (
              <TableRow
                key={inc.id}
                onClick={() => onSelectAction(inc.id)}
                className="cursor-pointer"
              >
                <TableCell>
                  <span className="flex items-center gap-1.5">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: inc.productColor }}
                    />
                    <span className="text-muted-foreground">
                      {inc.productName}
                    </span>
                  </span>
                </TableCell>
                <TableCell className="font-medium">{inc.title}</TableCell>
                <TableCell>
                  <StatusBadge status={inc.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDateShort(inc.startDate)}
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground">
                  {formatDateShort(inc.endDate)}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {inc.owner || "—"}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap">
                  {formatCurrency(inc.value, inc.currency)}
                </TableCell>
                <TableCell className="text-right whitespace-nowrap text-muted-foreground">
                  {formatCurrency(inc.cost, inc.currency)}
                </TableCell>
                <TableCell>
                  <RiskBadge risk={inc.riskLevel} />
                </TableCell>
                <TableCell className="text-right text-muted-foreground">
                  {inc.confidence}%
                </TableCell>
                <TableCell className="text-right">
                  {inc.dependencies.length > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      {inc.dependencies.length}
                      {crossCount > 0 && (
                        <Link2 className="size-3.5 text-violet-500" />
                      )}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
