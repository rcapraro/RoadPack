"use client"

import * as React from "react"
import { Dialog as SheetPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Sheet({ ...props }: React.ComponentProps<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className
      )}
      {...props}
    />
  )
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max)
}

function useResizableWidth({
  enabled,
  side,
  storageKey,
  minWidth,
  maxWidth,
}: {
  enabled: boolean
  side: "top" | "right" | "bottom" | "left"
  storageKey?: string
  minWidth: number
  maxWidth: number
}) {
  // Radix mounts the panel content through its Presence layer *after* this
  // component's layout effect would run, so a plain useRef is still null at
  // measure time (edge never resolves → handle stays hidden & pinned to x=0).
  // A callback ref fires whenever the node actually attaches, so we drive
  // measurement off node *state* and also keep a ref for the pointer handlers.
  const contentRef = React.useRef<HTMLDivElement | null>(null)
  const [contentNode, setContentNode] = React.useState<HTMLDivElement | null>(
    null
  )
  const setContentRef = React.useCallback((node: HTMLDivElement | null) => {
    contentRef.current = node
    setContentNode(node)
  }, [])
  // The sheet only mounts on client interaction (it starts closed), so reading
  // localStorage in the lazy initializer is safe — no SSR hydration mismatch.
  // Access is wrapped: localStorage can THROW (private mode, disabled by policy,
  // quota) and an unguarded throw here would crash the whole sheet on render.
  const [width, setWidth] = React.useState<number | undefined>(() => {
    if (!enabled || !storageKey || typeof window === "undefined") return undefined
    try {
      const stored = window.localStorage.getItem(storageKey)
      const parsed = stored ? Number(stored) : NaN
      if (!Number.isFinite(parsed)) return undefined
      return clamp(parsed, minWidth, Math.min(maxWidth, window.innerWidth * 0.95))
    } catch {
      return undefined
    }
  })
  // Last measured panel width — backs aria-valuenow before the first resize,
  // when `width` is still undefined.
  const [measured, setMeasured] = React.useState<number | null>(null)
  const [dragging, setDragging] = React.useState(false)
  // Pixel offset of the panel's resizable edge from the viewport left. The
  // handle is rendered `fixed` at this offset so it stays put while the panel's
  // body scrolls — an `absolute` child of the scroll container would scroll away.
  const [edge, setEdge] = React.useState<number | null>(null)
  const drag = React.useRef<{ startX: number; startWidth: number } | null>(null)

  const persist = React.useCallback(
    (w: number) => {
      if (!storageKey) return
      try {
        window.localStorage.setItem(storageKey, String(Math.round(w)))
      } catch {
        // storage unavailable (private mode / quota / disabled) — ignore
      }
    },
    [storageKey]
  )

  // Track the resizable edge of the panel as it mounts, resizes, or the window
  // resizes (the panel is viewport-anchored, so its edge moves with the window).
  React.useLayoutEffect(() => {
    const el = contentNode
    if (!enabled || !el || typeof ResizeObserver === "undefined") return
    const measure = () => {
      const rect = el.getBoundingClientRect()
      setEdge(side === "right" ? rect.left : rect.right)
      setMeasured(rect.width)
    }
    const onWindowResize = () => {
      // Keep a persisted width from overflowing a now-smaller viewport, which
      // would push the panel (and its handle) off-screen with no way to grab it.
      setWidth((w) =>
        w === undefined ? w : Math.min(w, maxWidth, window.innerWidth * 0.95)
      )
      measure()
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener("resize", onWindowResize)
    // The open animation slides the panel in (transform), which ResizeObserver
    // ignores — re-measure once it settles so the handle lands on the edge.
    el.addEventListener("animationend", measure)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", onWindowResize)
      el.removeEventListener("animationend", measure)
    }
  }, [enabled, side, maxWidth, contentNode])

  const maxAllowed =
    typeof window === "undefined"
      ? maxWidth
      : Math.min(maxWidth, window.innerWidth * 0.95)
  // Current effective width: the resized value, else the measured width, else
  // the floor — used for aria-valuenow and as the base for keyboard nudges.
  const currentWidth = width ?? measured ?? minWidth

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (!enabled) return
    e.preventDefault()
    const rect = contentRef.current?.getBoundingClientRect()
    drag.current = { startX: e.clientX, startWidth: rect?.width ?? minWidth }
    setDragging(true)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // no active pointer for this id — proceed without capture
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    // For a right-anchored panel, dragging left widens it; mirror for the left.
    const delta =
      side === "right"
        ? drag.current.startX - e.clientX
        : e.clientX - drag.current.startX
    setWidth(clamp(drag.current.startWidth + delta, minWidth, maxAllowed))
  }

  // Shared teardown for BOTH a normal pointerup and a canceled/lost pointer.
  // Without the pointercancel path, a UA-aborted gesture (OS gesture, context
  // menu) would leave the panel stuck dragging (transition:none + select-none)
  // with an unreleased pointer capture and an unpersisted width.
  function finishDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      // capture may already be gone on cancel — ignore
    }
    setWidth((w) => {
      if (w !== undefined) persist(w)
      return w
    })
  }

  // Keyboard resize (a11y): the handle is a focusable separator. Arrows nudge
  // (Shift = larger step) and Home/End jump to the bounds, mirroring drag
  // direction per anchored side.
  function resizeBy(delta: number) {
    const next = clamp(currentWidth + delta, minWidth, maxAllowed)
    setWidth(next)
    persist(next)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (!enabled) return
    const step = e.shiftKey ? 64 : 16
    switch (e.key) {
      case "ArrowLeft":
        e.preventDefault()
        resizeBy(side === "right" ? step : -step)
        break
      case "ArrowRight":
        e.preventDefault()
        resizeBy(side === "right" ? -step : step)
        break
      case "Home":
        e.preventDefault()
        resizeBy(-maxAllowed) // clamps down to minWidth
        break
      case "End":
        e.preventDefault()
        resizeBy(maxAllowed) // clamps up to maxAllowed
        break
    }
  }

  return {
    contentRef: setContentRef,
    dragging,
    edge,
    style:
      width !== undefined
        ? { width: `${width}px`, maxWidth: "none" }
        : undefined,
    aria: {
      "aria-valuemin": Math.round(minWidth),
      "aria-valuemax": Math.round(maxAllowed),
      "aria-valuenow": Math.round(currentWidth),
    },
    handleProps: {
      tabIndex: 0,
      onKeyDown,
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  }
}

function SheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  resizable = false,
  storageKey,
  minWidth = 480,
  maxWidth = 1100,
  style,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
  resizable?: boolean
  storageKey?: string
  minWidth?: number
  maxWidth?: number
}) {
  const canResize = resizable && (side === "right" || side === "left")
  const { contentRef, dragging, edge, style: resizeStyle, aria, handleProps } =
    useResizableWidth({ enabled: canResize, side, storageKey, minWidth, maxWidth })

  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        ref={canResize ? contentRef : undefined}
        data-slot="sheet-content"
        data-side={side}
        style={{
          ...style,
          ...resizeStyle,
          ...(dragging ? { transition: "none" } : {}),
        }}
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-popover bg-clip-padding text-sm text-popover-foreground shadow-lg transition duration-200 ease-in-out data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-open:animate-in data-open:fade-in-0 data-[side=bottom]:data-open:slide-in-from-bottom-10 data-[side=left]:data-open:slide-in-from-left-10 data-[side=right]:data-open:slide-in-from-right-10 data-[side=top]:data-open:slide-in-from-top-10 data-closed:animate-out data-closed:fade-out-0 data-[side=bottom]:data-closed:slide-out-to-bottom-10 data-[side=left]:data-closed:slide-out-to-left-10 data-[side=right]:data-closed:slide-out-to-right-10 data-[side=top]:data-closed:slide-out-to-top-10",
          // The fixed sm:max-w-sm cap only applies to NON-resizable panels.
          // For resizable ones it would out-specificity the caller's sm:max-w-*
          // (different variant prefix → tailwind-merge keeps both, and the
          // attribute-qualified selector wins), pinning the panel below minWidth.
          !canResize &&
            "data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm",
          dragging && "select-none",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close data-slot="sheet-close" asChild>
            <Button
              variant="ghost"
              className="absolute top-3 right-3"
              size="icon-sm"
            >
              <XIcon
              />
              <span className="sr-only">Close</span>
            </Button>
          </SheetPrimitive.Close>
        )}
        {/* The resize handle MUST live inside Content: Radix's dismissable layer
            closes the sheet on any pointer-down outside Content, so a sibling
            handle would dismiss the panel instead of dragging. It's `fixed`
            (positioned at the measured panel edge) so it neither scrolls with
            the body nor affects layout. */}
        {canResize && (
          <div
            data-slot="sheet-resize-handle"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize panel"
            style={{
              left: edge ?? 0,
              visibility: edge === null ? "hidden" : undefined,
            }}
            className="group fixed inset-y-0 z-50 flex w-4 -translate-x-1/2 cursor-col-resize touch-none items-center justify-center outline-none"
            {...aria}
            {...handleProps}
          >
            <span
              className={cn(
                "h-16 w-1.5 rounded-full bg-primary/70 shadow-sm transition-[height,background-color] group-hover:h-24 group-hover:bg-primary group-focus-visible:h-24 group-focus-visible:bg-primary group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-1",
                dragging && "h-24 bg-primary"
              )}
            />
          </div>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-0.5 p-4", className)}
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", className)}
      {...props}
    />
  )
}

function SheetTitle({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "text-base font-medium text-foreground",
        className
      )}
      {...props}
    />
  )
}

function SheetDescription({
  className,
  ...props
}: React.ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
