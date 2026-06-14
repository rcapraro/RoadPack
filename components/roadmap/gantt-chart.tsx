"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";

import "./frappe-gantt.css";
import { addDaysISO } from "@/lib/domain/timeline";
import {
  precedenceEdge,
  type IncrementWithRelations,
  type Product,
} from "@/lib/domain/types";

const DEFAULT_DURATION_DAYS = 30;

// Absolute floor for fitted column width — a hard backstop.
const MIN_COL_WIDTH = 28;

// We also never shrink below this fraction of the view mode's *natural* column
// width. frappe sizes each mode's column for its own labels (e.g. 120px for
// full month names in Month view), so dropping much below that makes the
// labels overlap. Past this floor we let the timeline scroll horizontally
// instead of squashing it.
const MIN_FIT_RATIO = 0.65;

// Minimal shape of the frappe-gantt instance internals we read to fit columns.
type FittableGantt = {
  config?: { column_width?: number; view_mode?: { column_width?: number } };
  dates?: unknown[];
  update_options?: (opts: { column_width: number }) => void;
};

// frappe-gantt parses our "YYYY-MM-DD" strings as LOCAL dates and hands back
// local Date objects in its callbacks, so we format with local getters to
// round-trip without drift. "today"/default-create dates use the SAME local
// basis — using UTC (e.g. toISOString) here would shift the day by one in
// timezones east of UTC.
function fmtLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const todayISO = () => fmtLocal(new Date());

const ARROW_HIT_CLASS = "rp-arrow-hit";

// frappe draws each dependency arrow as a thin (~1.5px) SVG path — nearly
// impossible to click precisely. We overlay each with a wide, transparent
// "hit" path inserted JUST BEFORE the real one: events go to the wide hit
// (the visible path is pointer-events:none), the visible arrow still paints on
// top, and CSS can highlight it via the `.hit:hover + path` sibling selector.
// cloneNode copies the geometry plus data-from/data-to, so the dblclick handler
// resolves the same dependency from either path.
function buildArrowHits(root: HTMLElement, title?: string) {
  const layer = root.querySelector(".arrow");
  if (!layer) return;
  layer.querySelectorAll(`.${ARROW_HIT_CLASS}`).forEach((n) => n.remove());
  layer
    .querySelectorAll<SVGPathElement>(`path:not(.${ARROW_HIT_CLASS})`)
    .forEach((path) => {
      const hit = path.cloneNode(false) as SVGPathElement;
      hit.setAttribute("class", ARROW_HIT_CLASS);
      // Native SVG tooltip so hovering an arrow reveals it is deletable.
      if (title) {
        const titleEl = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "title",
        );
        titleEl.textContent = title;
        hit.appendChild(titleEl);
      }
      layer.insertBefore(hit, path);
    });
}

// After a drag reschedule frappe repositions the visible arrows in place
// (no re-init), so realign the hit overlays. Real/hit paths are created in
// lockstep, so index matching holds.
function syncArrowHits(root: HTMLElement) {
  const layer = root.querySelector(".arrow");
  if (!layer) return;
  const reals = layer.querySelectorAll<SVGPathElement>(
    `path:not(.${ARROW_HIT_CLASS})`,
  );
  const hits = layer.querySelectorAll<SVGPathElement>(`.${ARROW_HIT_CLASS}`);
  reals.forEach((real, i) => {
    hits[i]?.setAttribute("d", real.getAttribute("d") ?? "");
  });
}

type FrappeTaskInput = {
  id: string;
  name: string;
  start: string;
  end: string;
  progress: number;
  // Color the PROGRESS fill (not the bar track) with the product color: the
  // filled portion shows product identity, the unfilled remainder is a neutral
  // gray track (set in CSS). frappe maps this to $bar_progress.style.fill.
  color_progress: string;
  custom_class: string;
  dependencies: string[];
};

/**
 * Maps increments → frappe-gantt tasks, ordered & colored by product, with
 * dependency arrows derived from depends_on / blocks edges (relates_to omitted).
 */
function buildTasks(
  products: Product[],
  increments: IncrementWithRelations[],
): FrappeTaskInput[] {
  const order = new Map(products.map((p, i) => [p.id, i]));
  const visible = new Set(increments.map((i) => i.id));

  const predecessors = new Map<string, Set<string>>();
  const addPred = (dependent: string, prerequisite: string) => {
    if (!visible.has(dependent) || !visible.has(prerequisite)) return;
    const set = predecessors.get(dependent) ?? new Set<string>();
    set.add(prerequisite);
    predecessors.set(dependent, set);
  };
  for (const inc of increments) {
    for (const dep of inc.dependencies) {
      // [before, after]: `before` precedes `after`, i.e. `before` is a
      // predecessor of `after`. relates_to → null → no arrow.
      const pe = precedenceEdge(
        dep.sourceIncrementId,
        dep.targetIncrementId,
        dep.type,
      );
      if (pe) addPred(pe[1], pe[0]);
    }
  }

  return [...increments]
    .sort((a, b) => {
      const pa = order.get(a.productId) ?? 0;
      const pb = order.get(b.productId) ?? 0;
      if (pa !== pb) return pa - pb;
      return a.startDate.localeCompare(b.startDate);
    })
    .map((inc) => ({
      id: inc.id,
      name: inc.title,
      start: inc.startDate,
      end: inc.endDate,
      progress: inc.status === "done" ? 100 : inc.progress,
      color_progress: inc.productColor,
      // frappe-gantt calls classList.add(custom_class) — must be a SINGLE token
      // (no spaces), otherwise it throws and the chart fails to mount.
      custom_class:
        inc.riskLevel === "high"
          ? "rp-bar-risk"
          : inc.status === "blocked"
            ? "rp-bar-blocked"
            : "rp-bar",
      dependencies: Array.from(predecessors.get(inc.id) ?? []),
    }));
}

export function GanttChart({
  products,
  increments,
  onSelect,
  onCreateAt,
  onUpdateDates,
  onDeleteDependency,
  defaultCreateProductId,
}: {
  products: Product[];
  increments: IncrementWithRelations[];
  onSelect: (id: string) => void;
  onCreateAt: (productId: string, startDate: string, endDate: string) => void;
  onUpdateDates: (id: string, startDate: string, endDate: string) => void;
  // Double-click on a dependency arrow. frappe draws arrows prerequisite → dependent,
  // so `fromId` is the prerequisite and `toId` the dependent increment.
  onDeleteDependency: (fromId: string, toId: string) => void;
  defaultCreateProductId?: string;
}) {
  const t = useTranslations("GanttChart");
  const containerRef = useRef<HTMLDivElement>(null);

  // Guards against re-entrancy: update_options() re-renders and fires
  // on_view_change, which would otherwise call fitColumns again.
  const fittingRef = useRef(false);

  // Compress columns so the full date range fits the container width (avoiding
  // a horizontal scrollbar) when it reasonably can — never wider than the view
  // mode's natural column, never thinner than MIN_COL_WIDTH.
  const fitColumns = (instance: unknown) => {
    if (!instance) return;
    const gantt = instance as FittableGantt;
    const el = containerRef.current;
    const cfg = gantt.config;
    const count = gantt.dates?.length ?? 0;
    if (!el || fittingRef.current || !cfg || count === 0) return;
    const modeDefault = cfg.view_mode?.column_width ?? cfg.column_width ?? 45;
    const fitted = Math.floor(el.clientWidth / count);
    // Floor: the larger of the absolute backstop and a fraction of this mode's
    // natural width, so long ranges scroll horizontally rather than squashing
    // the labels into each other.
    const floor = Math.max(MIN_COL_WIDTH, Math.round(modeDefault * MIN_FIT_RATIO));
    const target = Math.max(floor, Math.min(modeDefault, fitted));
    if (target === cfg.column_width) return;
    fittingRef.current = true;
    try {
      gantt.update_options?.({ column_width: target });
    } finally {
      fittingRef.current = false;
    }
  };

  // frappe-gantt measures the container width once at init and doesn't reflow
  // on resize. Bump this nonce when the container's width actually changes
  // (window resize, orientation change, panel toggle) to force a re-init so
  // bars stay aligned. Debounced + width-gated so scroll/height jitter is a
  // no-op.
  const [resizeNonce, setResizeNonce] = useState(0);
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let lastWidth = el.clientWidth;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0);
      if (width === 0 || width === lastWidth) return;
      lastWidth = width;
      clearTimeout(timer);
      timer = setTimeout(() => setResizeNonce((n) => n + 1), 150);
    });
    ro.observe(el);
    return () => {
      clearTimeout(timer);
      ro.disconnect();
    };
  }, []);

  // Keep latest callbacks without forcing the chart to re-init. Updated in an
  // effect (not during render) so frappe's event callbacks always see the
  // current handlers while the chart instance stays stable.
  const handlers = useRef({
    onSelect,
    onCreateAt,
    onUpdateDates,
    onDeleteDependency,
    defaultCreateProductId,
    products,
  });
  useEffect(() => {
    handlers.current = {
      onSelect,
      onCreateAt,
      onUpdateDates,
      onDeleteDependency,
      defaultCreateProductId,
      products,
    };
  });

  // Bar editing is wired to frappe's native on_double_click (below) — it
  // already ignores the dblclick that lands right after a drag (its
  // `action_completed` guard), so rescheduling never opens the editor. frappe
  // has no event for dependency arrows, so we delegate THOSE here. The listener
  // lives on the persistent container (it survives chart re-inits — only its
  // innerHTML is swapped); arrow paths carry data-from/data-to.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onDblClick = (e: MouseEvent) => {
      const arrow = (e.target as Element | null)?.closest(
        "[data-from][data-to]",
      );
      if (!arrow) return;
      const from = arrow.getAttribute("data-from");
      const to = arrow.getAttribute("data-to");
      if (from && to) handlers.current.onDeleteDependency(from, to);
    };
    el.addEventListener("dblclick", onDblClick);
    return () => el.removeEventListener("dblclick", onDblClick);
  }, []);

  const tasks = useMemo(
    () => buildTasks(products, increments),
    [products, increments],
  );

  // Re-init only when the underlying tasks actually change (add/remove/title/
  // color/deps/dates). Client-only state (drawer, forms) does NOT re-init, and
  // a drag is owned by frappe, so neither flickers the chart.
  const signature = useMemo(
    () =>
      JSON.stringify(
        tasks.map((t) => [
          t.id,
          t.start,
          t.end,
          t.progress,
          t.color_progress,
          t.name,
          t.custom_class,
          t.dependencies,
        ]),
      ),
    [tasks],
  );

  useEffect(() => {
    if (tasks.length === 0) return;
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;

    (async () => {
      const mod = await import("frappe-gantt");
      const Gantt = mod.default;
      if (cancelled || !containerRef.current) return;

      // Preserve horizontal scroll across re-inits.
      const prevScroll =
        containerRef.current.querySelector<HTMLElement>(".gantt-container")
          ?.scrollLeft ?? 0;
      containerRef.current.innerHTML = "";

      // Guard the render: a throw here would otherwise become an unhandled
      // rejection that Fast Refresh treats as fatal and hard-reloads on — which
      // loops if the error recurs on every mount.
      try {
        // Declared before construction: frappe fires on_view_change *during*
        // the constructor (before the binding would otherwise exist), so the
        // callback reads this `let` — null on that first synchronous call,
        // which fitColumns ignores; we fit explicitly right after.
        let gantt: unknown = null;
        gantt = new Gantt(containerRef.current, tasks, {
          view_mode: "Month",
          view_mode_select: true,
          readonly_progress: true,
          infinite_padding: false,
          today_button: true,
          lines: "both",
          // No weekend shading: frappe draws it day-by-day, which at month
          // scale collapses into a noisy cluster of thin gray stripes.
          holidays: null,
          popup: () => false,
          // Edit on DOUBLE click only. frappe's dblclick handler is gated by an
          // `action_completed` flag, so the dblclick fired at the end of a drag
          // is swallowed — rescheduling never opens the editor. We bind no
          // on_click, so single clicks are inert.
          on_double_click: (task: { id: string }) =>
            handlers.current.onSelect(task.id),
          on_date_change: (task, start, end) => {
            handlers.current.onUpdateDates(
              task.id,
              fmtLocal(start),
              fmtLocal(end),
            );
            const root = containerRef.current;
            if (root) requestAnimationFrame(() => syncArrowHits(root));
          },
          on_date_click: (date) => {
            const start = fmtLocal(date);
            const productId =
              handlers.current.defaultCreateProductId ||
              handlers.current.products[0]?.id ||
              "";
            if (!productId) return;
            handlers.current.onCreateAt(
              productId,
              start,
              addDaysISO(start, DEFAULT_DURATION_DAYS),
            );
          },
          // Re-fit columns whenever the user switches view mode (Day/Month/…).
          // The re-render recreates the arrows, so rebuild their hit overlays.
          on_view_change: () => {
            fitColumns(gantt);
            const root = containerRef.current;
            if (root)
              requestAnimationFrame(() =>
                buildArrowHits(root, t("removeDependencyHint")),
              );
          },
        });

        // Shrink the column width so the whole date range fits the container
        // width (no horizontal scroll) when it reasonably can, keeping a floor
        // so long roadmaps stay readable and scroll instead of becoming a sliver.
        fitColumns(gantt);

        // Add the wide, transparent hit overlays so arrows are easy to target.
        if (containerRef.current)
          buildArrowHits(containerRef.current, t("removeDependencyHint"));

        const scroller =
          containerRef.current.querySelector<HTMLElement>(".gantt-container");
        if (scroller && prevScroll) scroller.scrollLeft = prevScroll;
      } catch (err) {
        console.error("Failed to render Gantt chart:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, resizeNonce]);

  return (
    <div className="rounded-lg border bg-card">
      {/* Per-product quick-add pills (also act as the color legend). Styled as
          clear buttons so the click-to-create intent reads as actionable. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2 text-xs">
        <span className="text-muted-foreground">{t("hint")}</span>
        <div className="flex items-center gap-3 text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span
              className="h-3 w-5 rounded-sm border-2"
              style={{ borderColor: "var(--rp-risk)" }}
            />
            {t("legendRisk")}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="h-3 w-5 rounded-sm border-2 border-dashed"
              style={{ borderColor: "var(--rp-risk)" }}
            />
            {t("legendBlocked")}
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground">{t("quickAddLabel")}</span>
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                onCreateAt(
                  p.id,
                  todayISO(),
                  addDaysISO(todayISO(), DEFAULT_DURATION_DAYS),
                )
              }
              className="group flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              title={t("addIncrementTo", { product: p.name })}
              aria-label={t("addIncrementTo", { product: p.name })}
            >
              <span
                className="size-2.5 rounded-full"
                style={{ backgroundColor: p.color }}
              />
              {p.name}
              <Plus className="size-3 opacity-70 transition-opacity group-hover:opacity-100" />
            </button>
          ))}
        </div>
      </div>

      {tasks.length === 0 ? (
        <div className="p-10 text-center text-sm text-muted-foreground">
          {t("emptyState")}
        </div>
      ) : (
        <div className="overflow-hidden p-1">
          <div ref={containerRef} className="rp-gantt" />
        </div>
      )}
    </div>
  );
}
