"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CircleQuestionMark, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FrappeViewMode } from "frappe-gantt";

import "./frappe-gantt.css";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addDaysISO } from "@/lib/domain/timeline";
import {
  precedenceEdge,
  type IncrementWithRelations,
  type Product,
} from "@/lib/domain/types";
import type { IncrementDateChange } from "@/lib/actions/increments";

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
  options?: { column_width?: number };
  dates?: unknown[];
  // Re-render at the current (or given) view mode; second arg preserves scroll.
  change_view_mode?: (
    mode?: string | FrappeViewMode,
    keepScroll?: boolean,
  ) => void;
  // The "Today" button frappe creates; its text is hardcoded English, so we
  // override it with the localized label after construction.
  $today_button?: HTMLElement;
};

// Build the three offered scales with LOCALIZED dropdown labels (frappe renders
// each <option> from the mode's `name` and resolves selections by it, so the
// label IS the name), ordered Week → Month → Year.
//
// Week/Year are cloned from frappe's built-ins (Gantt.VIEW_MODE) so their date
// formatters are preserved verbatim and only the displayed label changes. Month
// is authored from scratch because frappe's built-in declares its lower row as
// the STRING "MMMM", which frappe compiles once into a closure bound to the
// first instance's language — so month names would never re-translate after a
// locale switch. A FUNCTION lower_text is instead called with the live `lang`
// every render (Intl long month, capitalized to match frappe's formatting).
//
// frappe forces view_mode = view_modes[0], so the requested Week-first order
// would make Week the initial scale; we return `initial` (Month — the readable
// default for a multi-year roadmap) separately and switch to it after init.
function buildViewModes(
  Gantt: { VIEW_MODE: Record<string, FrappeViewMode> },
  labels: { week: string; month: string; year: string },
): { modes: FrappeViewMode[]; initial: FrappeViewMode } {
  const month: FrappeViewMode = {
    name: labels.month,
    padding: "2m",
    step: "1m",
    column_width: 120,
    date_format: "YYYY-MM",
    lower_text: (date: Date, _prev: Date | null, lang: string) => {
      const m = new Intl.DateTimeFormat(lang, { month: "long" }).format(date);
      return m.charAt(0).toUpperCase() + m.slice(1);
    },
    upper_text: (date: Date, prev: Date | null) =>
      !prev || date.getFullYear() !== prev.getFullYear()
        ? String(date.getFullYear())
        : "",
    thick_line: (date: Date) => date.getMonth() % 3 === 0,
    snap_at: "7d",
  };
  const week: FrappeViewMode = { ...Gantt.VIEW_MODE.WEEK, name: labels.week };
  const year: FrappeViewMode = { ...Gantt.VIEW_MODE.YEAR, name: labels.year };
  return { modes: [week, month, year], initial: month };
}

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

// The currently selected chart entity: a task bar (by id) or a dependency arrow
// (by its prerequisite→dependent endpoints). Drives the highlight and what the
// Delete key removes.
type Selection =
  | { kind: "bar"; id: string }
  | { kind: "arrow"; from: string; to: string };

// Paint the persistent selection highlight: a violet ring on the selected bar
// or a thickened violet stroke on the selected arrow. Targets the VISIBLE arrow
// path only (the transparent hit overlay shares its data-from/data-to, so we
// exclude it). Clears any prior highlight first, so it doubles as a deselect.
// Called whenever the selection changes and after each (re)render, since frappe
// wipes the DOM on re-init.
function applySelection(root: HTMLElement, sel: Selection | null) {
  root
    .querySelectorAll(".rp-selected")
    .forEach((n) => n.classList.remove("rp-selected"));
  if (!sel) return;
  if (sel.kind === "bar") {
    root
      .querySelector(`.bar-wrapper[data-id="${CSS.escape(sel.id)}"]`)
      ?.classList.add("rp-selected");
  } else {
    root
      .querySelectorAll(
        `.arrow path:not(.${ARROW_HIT_CLASS})[data-from="${CSS.escape(sel.from)}"][data-to="${CSS.escape(sel.to)}"]`,
      )
      .forEach((p) => p.classList.add("rp-selected"));
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

// Bar-label layout (see applyBarLabels / positionLabelBackdrop).
const LABEL_FIT_PAD = 6; // breathing room for the text inside the bar, each side
const LABEL_MIN_WIDTH = 16; // below this the text is dropped (tooltip still shows)
const PILL_PAD_X = 4; // translucent pill padding around the glyph box
const PILL_PAD_Y = 1.5;
const PILL_RADIUS = 3;

// frappe paints a bar's track flat gray and overlays a solid product-color
// PROGRESS fill sized to `progress`%. We replace the gray track with a diagonal
// HATCH in the same product color at reduced opacity, so every bar reads as one
// product color: SOLID for the done portion, HATCHED for the remainder. A
// not-started (planned) bar is therefore fully hatched, an in-progress bar is
// part solid / part hatched, and a done bar is fully solid — a single coherent
// visual language instead of a dull gray track.
//
// frappe owns the bars and recreates them on re-init / view-change (wiping any
// fill we set), so we (re)apply this from the DOM after each render rather than
// through task options. SVG rects can't be hatched via CSS, so we inject one
// <pattern> paint server per distinct product color and point each bar at it.
function applyBarHatch(root: HTMLElement, colorById: Map<string, string>) {
  const svg = root.querySelector<SVGSVGElement>("svg.gantt");
  if (!svg) return;

  let defs = svg.querySelector<SVGDefsElement>("defs.rp-defs");
  if (!defs) {
    defs = document.createElementNS(SVG_NS, "defs");
    defs.setAttribute("class", "rp-defs");
    svg.prepend(defs);
  }

  const ensurePattern = (color: string) => {
    const id = "rp-hatch-" + color.replace(/[^a-zA-Z0-9]/g, "");
    if (defs!.querySelector(`#${id}`)) return id;
    const pattern = document.createElementNS(SVG_NS, "pattern");
    pattern.setAttribute("id", id);
    pattern.setAttribute("patternUnits", "userSpaceOnUse");
    pattern.setAttribute("width", "9");
    pattern.setAttribute("height", "9");
    pattern.setAttribute("patternTransform", "rotate(45)");
    // Faint wash + a thin stripe, rotated to read as fine diagonal hatching.
    const bg = document.createElementNS(SVG_NS, "rect");
    bg.setAttribute("width", "9");
    bg.setAttribute("height", "9");
    bg.setAttribute("fill", color);
    bg.setAttribute("fill-opacity", "0.13");
    const stripe = document.createElementNS(SVG_NS, "rect");
    stripe.setAttribute("width", "1");
    stripe.setAttribute("height", "9");
    stripe.setAttribute("fill", color);
    stripe.setAttribute("fill-opacity", "0.5");
    pattern.append(bg, stripe);
    defs!.appendChild(pattern);
    return id;
  };

  root.querySelectorAll<SVGGElement>(".bar-wrapper").forEach((w) => {
    const id = w.getAttribute("data-id");
    const color = id ? colorById.get(id) : undefined;
    const bar = w.querySelector<SVGRectElement>(".bar");
    if (!color || !bar) return;
    bar.style.fill = `url(#${ensurePattern(color)})`;
  });
}

// frappe centers a bar's label when it fits and shoves it OUTSIDE — to the
// right of the bar end, with the `big` class — when it doesn't, so long titles
// spill across neighbouring rows. We instead keep every label centered INSIDE
// its bar: truncate it to fit with an ellipsis, expose the full title as a
// native hover tooltip on the bar, and back the text with a translucent,
// theme-colored pill so it stays legible over any product color or hatch.
//
// frappe (re)positions labels from a requestAnimationFrame (and re-adds `big`),
// so this must run AFTER that — call it from a rAF, and reapply after re-init,
// view changes, and drags resize the bars.

// Size and position the translucent pill behind a single bar label, measured
// from the label's CURRENTLY-rendered glyph box. Split out of applyBarLabels so
// the same logic can run from the MutationObserver in the render effect: frappe
// moves only `.bar-label` during a drag/resize (update_label_position), never
// our injected `.rp-label-bg`, so without this the pill desyncs — and because
// frappe skips the trailing on_date_change when a resize ends mid-day, the
// stale pill would otherwise never get re-synced.
//
// The caller may pass a box it already measured (with text-anchor:start the
// glyph's left edge is `labelX`), letting applyBarLabels reuse its single
// getBBox instead of forcing a second reflow per bar. The observer path passes
// nothing and re-measures fresh — anchor-independent.
function positionLabelBackdrop(
  label: SVGTextElement,
  box?: DOMRect,
  labelX?: number,
) {
  const parent = label.parentNode as Element | null;
  if (!parent) return;
  // Bar too narrow for any text: applyBarLabels cleared it — drop the pill too.
  if (!label.textContent) {
    parent.querySelector(".rp-label-bg")?.remove();
    return;
  }
  let bg = parent.querySelector<SVGRectElement>(".rp-label-bg");
  if (!bg) {
    bg = document.createElementNS(SVG_NS, "rect") as SVGRectElement;
    bg.setAttribute("class", "rp-label-bg");
    parent.insertBefore(bg, label);
  }
  // Reuse the caller's measurement when given; otherwise measure now. y/width/
  // height are position-independent; x comes from labelX (provided) or the
  // freshly-measured box.x.
  const measured = box ?? label.getBBox();
  const x = labelX ?? measured.x;
  bg.setAttribute("x", String(x - PILL_PAD_X));
  bg.setAttribute("y", String(measured.y - PILL_PAD_Y));
  bg.setAttribute("width", String(measured.width + PILL_PAD_X * 2));
  bg.setAttribute("height", String(measured.height + PILL_PAD_Y * 2));
  bg.setAttribute("rx", String(PILL_RADIUS));
}

function applyBarLabels(root: HTMLElement) {
  root.querySelectorAll<SVGGElement>(".bar-wrapper").forEach((w) => {
    const bar = w.querySelector<SVGRectElement>(".bar");
    const label = w.querySelector<SVGTextElement>(".bar-label");
    if (!bar || !label) return;

    // Cache the untruncated title once: we overwrite textContent below, and a
    // drag re-runs this — re-truncating an already-clipped string would compound.
    let full = label.getAttribute("data-full");
    if (full === null) {
      full = label.textContent ?? "";
      label.setAttribute("data-full", full);
    }

    // Native tooltip on the bar carries the full, untruncated title.
    let title = bar.querySelector<SVGTitleElement>("title");
    if (!title) {
      title = document.createElementNS(SVG_NS, "title") as SVGTitleElement;
      bar.appendChild(title);
    }
    title.textContent = full;

    const barX = parseFloat(bar.getAttribute("x") || "0");
    const barW = parseFloat(bar.getAttribute("width") || "0");
    const maxW = barW - LABEL_FIT_PAD * 2;

    // Center inside the bar using frappe's OWN layout math — text-anchor:start
    // with x = barX + barW/2 − labelWidth/2 (set after truncation, below) —
    // rather than text-anchor:middle + x = center. frappe re-runs
    // update_label_position() on click and drag and only sets `x` (never the
    // anchor); with a middle anchor its x left-shifted the text by half its
    // width until our next pass recentered it. Matching frappe's math makes that
    // re-run a no-op, so the label no longer jumps. Drop `big` (its outside,
    // right-aligned layout for overflowing titles).
    label.classList.remove("big");
    label.setAttribute("text-anchor", "start");
    label.textContent = full;

    // Bar too narrow for even a clipped label: drop the text (the hover title
    // still reveals it). positionLabelBackdrop removes any leftover pill when
    // the label is empty — same path as the observer, single lookup scope.
    if (maxW < LABEL_MIN_WIDTH || !full) {
      label.textContent = "";
      positionLabelBackdrop(label);
      return;
    }

    // Trim to fit with an ellipsis, via binary search on the kept character
    // count: O(log n) getComputedTextLength() reflows instead of one per
    // dropped char. Trailing whitespace is stripped before the ellipsis.
    if (label.getComputedTextLength() > maxW) {
      const clip = (n: number) => full.slice(0, n).replace(/\s+$/, "") + "…";
      let lo = 1;
      let hi = full.length;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        label.textContent = clip(mid);
        if (label.getComputedTextLength() <= maxW) lo = mid;
        else hi = mid - 1;
      }
      label.textContent = clip(lo);
    }

    // Center the (truncated) label inside the bar the same way frappe does
    // (text-anchor:start, x = barCenter − labelWidth/2), so frappe's own
    // update_label_position() re-runs land on the identical x and the label
    // doesn't jump. Measure once and hand the box to positionLabelBackdrop so
    // the pill is sized without a second reflow (width/y are x-independent).
    const box = label.getBBox();
    const labelX = barX + barW / 2 - box.width / 2;
    label.setAttribute("x", String(labelX));
    positionLabelBackdrop(label, box, labelX);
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
  onSelectAction,
  onCreateAtAction,
  onUpdateDatesAction,
  onDeleteDependencyAction,
  onRequestDeleteIncrementAction,
}: {
  products: Product[];
  increments: IncrementWithRelations[];
  onSelectAction: (id: string) => void;
  onCreateAtAction: (productId: string, startDate: string, endDate: string) => void;
  // One drag/resize, coalesced on release: a bar plus any dependents it dragged
  // along (move_dependencies). Persisted as a single batch (see pendingDates).
  onUpdateDatesAction: (changes: IncrementDateChange[]) => void;
  // Request removal of a dependency arrow (double-click, or select + Delete).
  // frappe draws arrows prerequisite → dependent, so `fromId` is the
  // prerequisite and `toId` the dependent increment.
  onDeleteDependencyAction: (fromId: string, toId: string) => void;
  // Delete pressed while a bar is selected — request removal of that increment.
  onRequestDeleteIncrementAction: (id: string) => void;
}) {
  const t = useTranslations("GanttChart");
  // Drives frappe's date label localization (month names, week ranges).
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);

  // Single-click selects a bar or arrow (highlighted); pressing Delete then
  // removes it (via the parent's confirm dialog).
  const [selected, setSelected] = useState<Selection | null>(null);

  // Derived, validated selection: drops a pick whose target is no longer on the
  // chart (the bar was deleted, or an arrow endpoint got filtered out), so a
  // later Delete can't act on something that's gone. Computed during render
  // rather than synced via setState-in-effect.
  const effectiveSelected = useMemo(() => {
    if (!selected) return null;
    const ids = new Set(increments.map((i) => i.id));
    if (selected.kind === "bar") return ids.has(selected.id) ? selected : null;
    return ids.has(selected.from) && ids.has(selected.to) ? selected : null;
  }, [selected, increments]);

  // A ref mirrors the validated selection so the stable keydown listener always
  // reads the current value without re-binding.
  const selectedRef = useRef(effectiveSelected);
  useEffect(() => {
    selectedRef.current = effectiveSelected;
  });

  // Repaint the highlight whenever the selection changes (the (re)render effect
  // reapplies it after frappe rebuilds the DOM).
  useEffect(() => {
    const root = containerRef.current;
    if (root) applySelection(root, effectiveSelected);
  }, [effectiveSelected]);

  // Guards against re-entrancy: update_options() re-renders and fires
  // on_view_change, which would otherwise call fitColumns again.
  const fittingRef = useRef(false);

  // The user's current scale, kept across chart re-inits so a data-driven
  // rebuild (a persisted drag/resize revalidating the roadmap, a locale switch)
  // keeps it instead of snapping back to the Month default. Stored as an index
  // into viewModes ([week, month, year]) — locale-independent, unlike the
  // localized mode names. null until the first on_view_change → Month default.
  const viewModeIndex = useRef<number | null>(null);

  // Size columns so the full date range spans the container width: SHRINK a long
  // range to avoid a horizontal scrollbar (down to a floor, past which we scroll
  // instead of squashing labels), and GROW a short range so the timeline fills
  // the width rather than huddling in a narrow strip (e.g. Year view, which has
  // only a handful of columns and would otherwise sit at its 120px natural width).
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
    // the labels into each other. No upper cap — `fitted` already spans exactly
    // the container, so wide columns only happen when the range is short.
    const floor = Math.max(MIN_COL_WIDTH, Math.round(modeDefault * MIN_FIT_RATIO));
    const target = Math.max(floor, fitted);
    if (target === cfg.column_width) return;
    fittingRef.current = true;
    try {
      // Set the fitted width on the live options, then re-render at the CURRENT
      // mode. We deliberately avoid update_options(): with a custom `view_modes`
      // list, frappe's setup_options resets view_mode to view_modes[0] on every
      // update_options call, so a column re-fit would snap the scale back to the
      // default. change_view_mode() with no mode arg keeps the user's selection
      // and reads the new width from options.column_width; `true` preserves scroll.
      if (gantt.options) gantt.options.column_width = target;
      gantt.change_view_mode?.(undefined, true);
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
    // Only re-init on a MEANINGFUL width change. Opening a dialog/drawer toggles
    // the body scroll-lock, which adds/removes the scrollbar gutter (~15px) and
    // briefly changes our width; a re-init there re-runs fitColumns and nudges
    // every bar's x/width — so a stray click that opened a dialog looked like
    // the increments "moving/resizing". Ignore sub-threshold deltas; real
    // resizes (window/panel) clear it comfortably.
    const WIDTH_REINIT_THRESHOLD = 24;
    const ro = new ResizeObserver((entries) => {
      const width = Math.round(entries[0]?.contentRect.width ?? 0);
      if (width === 0 || Math.abs(width - lastWidth) < WIDTH_REINIT_THRESHOLD)
        return;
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
    onSelect: onSelectAction,
    onUpdateDates: onUpdateDatesAction,
    onDeleteDependency: onDeleteDependencyAction,
    onRequestDeleteIncrement: onRequestDeleteIncrementAction,
  });
  useEffect(() => {
    handlers.current = {
      onSelect: onSelectAction,
      onUpdateDates: onUpdateDatesAction,
      onDeleteDependency: onDeleteDependencyAction,
      onRequestDeleteIncrement: onRequestDeleteIncrementAction,
    };
  });

  // Dates staged by on_date_change during a drag/resize, flushed once on pointer
  // release (see the mouseup effect below). frappe fires on_date_change MANY
  // times per gesture — once per snap step the bar crosses — and each persist
  // calls updateTag(ROADMAP_TAG), whose revalidation re-renders new props and
  // re-inits the chart. Persisting every intermediate frame let those
  // revalidations land out of order: an earlier (e.g. smaller, pre-final)
  // resize frame arriving last would rebuild the bar at that stale size — the
  // "move after resize shrinks it" bug. Coalescing to ONE write per gesture, at
  // the end, removes the race entirely.
  const pendingDates = useRef<Map<string, { start: string; end: string }> | null>(
    null,
  );
  useEffect(() => {
    const flush = () => {
      const pending = pendingDates.current;
      if (!pending || pending.size === 0) return;
      const changes = [...pending.entries()].map(([id, { start, end }]) => ({
        id,
        startDate: start,
        endDate: end,
      }));
      pending.clear();
      handlers.current.onUpdateDates(changes);
    };
    // frappe owns the gesture via svg/document mouseup (which bubble before
    // window), so by the time this fires the final on_date_change has already
    // staged the bar's last position.
    window.addEventListener("mouseup", flush);
    return () => window.removeEventListener("mouseup", flush);
  }, []);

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

  // Single click selects an arrow or a bar (capture phase, so frappe's own bar
  // handlers can't swallow it first); clicking empty chart space deselects.
  // The highlight effect above repaints from the resulting `selected` state.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      const arrow = target?.closest("[data-from][data-to]");
      if (arrow) {
        const from = arrow.getAttribute("data-from");
        const to = arrow.getAttribute("data-to");
        if (from && to) setSelected({ kind: "arrow", from, to });
        return;
      }
      const bar = target?.closest(".bar-wrapper");
      const id = bar?.getAttribute("data-id");
      setSelected(id ? { kind: "bar", id } : null);
    };
    el.addEventListener("click", onClick, true);
    return () => el.removeEventListener("click", onClick, true);
  }, []);

  // Keyboard on the selection: Escape clears it (unless a dialog owns Escape to
  // close itself); Delete / Backspace (the Mac delete key) removes the selected
  // entity — bar → its increment, arrow → its dependency — via the parent's
  // confirm dialog. Ignored while typing in a field/select or while any
  // dialog/drawer is open, so it can't fire underneath an editor or a
  // confirmation already showing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dialogOpen = !!document.querySelector(
        '[role="dialog"][data-state="open"]',
      );
      if (e.key === "Escape") {
        if (!dialogOpen) setSelected(null);
        return;
      }
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const sel = selectedRef.current;
      if (!sel) return;
      const tgt = e.target as HTMLElement | null;
      if (
        tgt &&
        (tgt.tagName === "INPUT" ||
          tgt.tagName === "TEXTAREA" ||
          tgt.tagName === "SELECT" ||
          tgt.isContentEditable)
      )
        return;
      if (dialogOpen) return;
      e.preventDefault();
      if (sel.kind === "bar") handlers.current.onRequestDeleteIncrement(sel.id);
      else handlers.current.onDeleteDependency(sel.from, sel.to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Clicking anywhere OUTSIDE the chart clears the selection, so a stray Delete
  // can't act on a bar/arrow the user has visually "left behind". Clicks inside
  // the chart are handled by the capture listener above (which re-selects or
  // deselects on empty space).
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const el = containerRef.current;
      if (el && !el.contains(e.target as Node)) setSelected(null);
    };
    document.addEventListener("mousedown", onDown, true);
    return () => document.removeEventListener("mousedown", onDown, true);
  }, []);

  const tasks = useMemo(
    () => buildTasks(products, increments),
    [products, increments],
  );

  // Localized string baked into the chart at init time (the native <title> on
  // arrow hit-paths). Folded into the signature below so an in-place locale
  // switch — which does NOT remount the chart — forces a re-init and refreshes
  // it, instead of leaving the previous language until an unrelated task edit.
  const removeDependencyHint = t("removeDependencyHint");

  // Re-init only when the underlying tasks (or the localized hint) actually
  // change (add/remove/title/color/deps/dates). Client-only state (drawer,
  // forms) does NOT re-init, and a drag is owned by frappe, so neither flickers.
  const signature = useMemo(
    () =>
      JSON.stringify([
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
        removeDependencyHint,
      ]),
    [tasks, removeDependencyHint],
  );

  // Increment id → product color, consumed by applyBarHatch to hatch the
  // unfilled remainder of every bar. Recomputed with tasks; the render effect
  // reapplies it.
  const barColors = useMemo(
    () => new Map(tasks.map((t) => [t.id, t.color_progress])),
    [tasks],
  );

  useEffect(() => {
    if (tasks.length === 0) return;
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;

    // Keep each label's pill backdrop glued to the label whenever frappe moves
    // it. frappe's update_label_position() only touches `.bar-label` (setting
    // its `x`) on every drag/resize frame, never our `.rp-label-bg`; and it
    // skips the trailing on_date_change when a resize lands mid-day, so relying
    // on that event left the pill stranded after a resize. Reacting to the
    // label's own `x` mutations covers both moves and resizes, live.
    const labelObserver = new MutationObserver((records) => {
      for (const r of records) {
        const target = r.target;
        if (
          target instanceof SVGTextElement &&
          target.classList.contains("bar-label")
        ) {
          positionLabelBackdrop(target);
        }
      }
    });

    (async () => {
      const mod = await import("frappe-gantt");
      const Gantt = mod.default;
      if (cancelled || !containerRef.current) return;

      // Localized, Week→Month→Year scales (see buildViewModes). `initialMode`
      // is Month — the readable default for a multi-year roadmap — which we
      // apply right after construction since frappe starts at view_modes[0].
      const { modes: viewModes, initial: initialMode } = buildViewModes(Gantt, {
        week: t("viewWeek"),
        month: t("viewMonth"),
        year: t("viewYear"),
      });

      // Snapshot the scale to restore BEFORE constructing: frappe's constructor
      // fires on_view_change with its Week default, which overwrites the ref, so
      // reading it post-construction would always yield Week. null → Month.
      const rememberedViewIndex = viewModeIndex.current;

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
          // Week/Month/Year only (nothing finer than a week), localized labels.
          view_modes: viewModes,
          view_mode_select: true,
          // Localizes date labels (month names, week ranges) to the active locale.
          language: locale,
          readonly_progress: true,
          // Drag a bar and its dependents follow, keeping the schedule coherent.
          // Each affected bar's new dates are staged by on_date_change and
          // flushed once on pointer release (see pendingDates), so moving a
          // prerequisite persists itself AND its dependents in one coalesced
          // pass per id — no per-frame write storm, no racing revalidations.
          move_dependencies: true,
          infinite_padding: false,
          today_button: true,
          lines: "both",
          // No weekend shading: frappe draws it day-by-day, which at month
          // scale collapses into a noisy cluster of thin gray stripes.
          holidays: null,
          popup: () => false,
          // Edit on DOUBLE click only. frappe's dblclick handler is gated by an
          // `action_completed` flag, so the dblclick fired at the end of a drag
          // is swallowed — rescheduling never opens the editor. We bind neither
          // on_click nor on_date_click, so single clicks — on a bar OR on empty
          // grid space — are inert (the capture-phase listener only updates the
          // selection highlight). Increments are created from the "quick add"
          // buttons below, never by clicking the timeline.
          on_double_click: (task: { id: string }) =>
            handlers.current.onSelect(task.id),
          on_date_change: (task, start, end) => {
            // Stage only — the actual persist happens once on pointer release
            // (see pendingDates / the mouseup flush effect). The visual resync
            // below still runs live so arrows and labels track the bar mid-drag.
            (pendingDates.current ??= new Map()).set(task.id, {
              start: fmtLocal(start),
              end: fmtLocal(end),
            });
            const root = containerRef.current;
            if (root)
              requestAnimationFrame(() => {
                syncArrowHits(root);
                applyBarLabels(root);
              });
          },
          // Re-fit columns whenever the user switches view mode (Day/Month/…).
          // The re-render recreates the arrows, so rebuild their hit overlays.
          // Also remember the active scale so the next re-init restores it (the
          // transient Week frappe fires during construction is harmless — it's
          // overwritten by the change_view_mode call right after construction).
          on_view_change: (mode: FrappeViewMode) => {
            const idx = viewModes.findIndex((m) => m.name === mode?.name);
            if (idx >= 0) viewModeIndex.current = idx;
            fitColumns(gantt);
            const root = containerRef.current;
            if (root)
              requestAnimationFrame(() => {
                buildArrowHits(root, t("removeDependencyHint"));
                applyBarHatch(root, barColors);
                applyBarLabels(root);
                applySelection(root, selectedRef.current);
              });
          },
        });

        // frappe initializes at view_modes[0] (Week, to keep it first in the
        // dropdown); switch to the user's current scale — Month on first mount,
        // otherwise whatever they last selected (see viewModeIndex) so a re-init
        // doesn't snap them back. Synchronous and pre-paint, so no Week flash.
        const targetMode =
          viewModes[rememberedViewIndex ?? viewModes.indexOf(initialMode)] ??
          initialMode;
        (gantt as FittableGantt).change_view_mode?.(targetMode);

        // frappe hardcodes the today-button label to "Today"; localize it.
        const todayBtn = (gantt as FittableGantt).$today_button;
        if (todayBtn) todayBtn.textContent = t("today");

        // Shrink the column width so the whole date range fits the container
        // width (no horizontal scroll) when it reasonably can, keeping a floor
        // so long roadmaps stay readable and scroll instead of becoming a sliver.
        fitColumns(gantt);

        // Add the wide, transparent hit overlays so arrows are easy to target.
        if (containerRef.current) {
          buildArrowHits(containerRef.current, t("removeDependencyHint"));
          // Hatch each bar's unfilled remainder in its product color.
          applyBarHatch(containerRef.current, barColors);
          // Restore the selection highlight after the DOM rebuild.
          applySelection(containerRef.current, selectedRef.current);
          // Truncate/backdrop labels AFTER frappe's own label-positioning rAF.
          const root = containerRef.current;
          requestAnimationFrame(() => applyBarLabels(root));
          // Watch the freshly-built bars for label repositioning (subtree, so it
          // catches every `.bar-label`). attributeFilter keeps us off unrelated
          // mutations; positioning `.rp-label-bg` never sets a `.bar-label` x, so
          // there's no feedback loop.
          const chart = containerRef.current.querySelector(".gantt");
          if (chart)
            labelObserver.observe(chart, {
              subtree: true,
              attributes: true,
              attributeFilter: ["x"],
            });
        }

        const scroller =
          containerRef.current.querySelector<HTMLElement>(".gantt-container");
        if (scroller && prevScroll) scroller.scrollLeft = prevScroll;
      } catch (err) {
        console.error("Failed to render Gantt chart:", err);
      }
    })();

    return () => {
      cancelled = true;
      labelObserver.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, resizeNonce]);

  return (
    <div className="rounded-lg border bg-card">
      {/* Toolbar: a compact help affordance (the long usage hint lives in its
          hover/focus popover to keep the bar narrow), the color legend, and the
          per-product quick-add pills. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2 text-xs">
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <CircleQuestionMark className="size-3.5" />
                {t("helpLabel")}
              </button>
            </TooltipTrigger>
            <TooltipContent
              side="bottom"
              align="start"
              className="max-w-xs flex-col items-start gap-1 leading-snug"
            >
              {/* The hint is a single " · "-separated string; render one action
                  per line with an aligned dot marker so it reads as a clean
                  list instead of one long run-on. */}
              {t("hint")
                .split(" · ")
                .map((line) => (
                  <span key={line} className="flex items-start gap-2">
                    <span
                      aria-hidden
                      className="mt-[0.4rem] size-1 shrink-0 rounded-full bg-current opacity-50"
                    />
                    <span>{line}</span>
                  </span>
                ))}
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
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
          <span className="flex items-center gap-1.5">
            {/* Diagonal hatch swatch — mirrors the SVG pattern on not-started
                bars (a vertical stripe rotated +45°, which renders as "/"),
                shown here in a neutral tint (bars use the product color). The
                CSS gradient angle is negated so its bands lean the SAME way as
                the SVG hatch rather than mirroring it. */}
            <span
              className="h-3 w-5 rounded-sm"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(-45deg, var(--muted-foreground) 0 0.5px, transparent 0.5px 6px)",
              }}
            />
            {t("legendNotStarted")}
          </span>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground">{t("quickAddLabel")}</span>
          {products.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() =>
                onCreateAtAction(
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
