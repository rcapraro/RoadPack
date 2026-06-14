import { AlertTriangle } from "lucide-react";
import { getTranslations } from "next-intl/server";

import { ProductsManager } from "@/components/product/products-manager";
import { getRoadmapData } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const t = await getTranslations("ProductsPage");
  let data;
  try {
    data = await getRoadmapData();
  } catch {
    return (
      <div className="mx-auto mt-10 max-w-lg rounded-lg border border-amber-200 bg-amber-50 p-6 text-amber-900">
        <div className="flex items-center gap-2 font-semibold">
          <AlertTriangle className="size-5" />
          {t("dbNotReachable")}
        </div>
        <p className="mt-2 text-sm">
          {t.rich("dbNotReachableHint", {
            code: (chunks) => <code>{chunks}</code>,
          })}
        </p>
      </div>
    );
  }

  const incrementCounts: Record<string, number> = {};
  for (const inc of data.increments) {
    incrementCounts[inc.productId] = (incrementCounts[inc.productId] ?? 0) + 1;
  }

  return (
    <ProductsManager
      products={data.products}
      incrementCounts={incrementCounts}
    />
  );
}
