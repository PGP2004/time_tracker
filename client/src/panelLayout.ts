import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { z } from "zod";

// Panel size and position (desktop only), remembered between visits.
// Drag the header to move it; drag an edge or corner to resize, and
// only that side moves — the opposite side stays put.
//
// The panel is laid out centered and then offset by (x, y). Centered
// means a width change spreads to both sides, so resizing shifts x by
// half the change to keep the far edge fixed.
//
// Height is null until dragged: the panel fits its content and the
// page scrolls. With a height set, the panel scrolls inside instead.
const layoutSchema = z.object({
  width: z.number(),
  height: z.number().nullable(),
  x: z.number(),
  y: z.number(),
});
type Layout = z.infer<typeof layoutSchema>;

/** A panel's default width (also how far apart two panels start). */
export const PANEL_WIDTH = 576;
// Smallest size where everything still fits: the calendar's stats
// rows need ~33 characters plus padding, and the header plus a few
// hour rows need ~320px of height.
const MIN_WIDTH = 500;
const MIN_HEIGHT = 320;
/** How much of the panel must stay on screen when moved. */
const KEEP_VISIBLE_PX = 80;

type Edge = "left" | "right" | "top" | "bottom";
type Drag = {
  startX: number;
  startY: number;
  start: Layout;
  startHeight: number;
  /** Maps the drag distance to a new layout: a move or a resize. */
  apply: (d: Drag, dx: number, dy: number) => Layout;
};

const clampWidth = (w: number) => Math.min(window.innerWidth, Math.max(MIN_WIDTH, w));
const clampHeight = (h: number) => Math.max(MIN_HEIGHT, h);

/** Keep the panel at least partly on screen. */
function clampPosition(l: Layout): Layout {
  const maxX = Math.max(0, window.innerWidth / 2 - KEEP_VISIBLE_PX);
  return {
    width: Math.round(clampWidth(l.width)),
    height: l.height === null ? null : Math.round(clampHeight(l.height)),
    x: Math.round(Math.max(-maxX, Math.min(l.x, maxX))),
    y: Math.round(Math.max(0, Math.min(l.y, window.innerHeight - KEEP_VISIBLE_PX))),
  };
}

/** The layout after dragging the given edges by (dx, dy). */
function resize(d: Drag, edges: Edge[], dx: number, dy: number): Layout {
  const s = d.start;
  let { width, height, x, y } = s;
  if (edges.includes("right") || edges.includes("left")) {
    const sign = edges.includes("right") ? 1 : -1;
    width = clampWidth(s.width + sign * dx);
    x = s.x + (sign * (width - s.width)) / 2;
  }
  if (edges.includes("bottom")) {
    height = clampHeight(d.startHeight + dy);
  } else if (edges.includes("top")) {
    height = clampHeight(d.startHeight - dy);
    y = s.y + (d.startHeight - height);
  }
  return { width, height, x, y };
}

/** The saved layout, if there is a valid one; otherwise the default. */
function loadLayout(key: string, home: Layout): Layout {
  let saved: unknown = null;
  try {
    saved = JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    // Not JSON: treat as no saved layout.
  }
  const parsed = layoutSchema.safeParse(saved);
  return parsed.success ? clampPosition(parsed.data) : home;
}

/** Whether a CSS media query matches right now, kept up to date. */
export function useMediaQuery(query: string): boolean {
  const media = useMemo(() => window.matchMedia(query), [query]);
  return useSyncExternalStore(
    (onChange) => {
      media.addEventListener("change", onChange);
      return () => media.removeEventListener("change", onChange);
    },
    () => media.matches,
  );
}

// Moving and resizing are desktop-only; on smaller screens the panel
// just fills the screen, whatever layout was saved.
const useIsDesktop = () => useMediaQuery("(min-width: 640px)");

// Where each resize handle sits, which edges it drags, and its cursor.
const HANDLES: { edges: Edge[]; className: string }[] = [
  { edges: ["right"], className: "inset-y-0 -right-2 w-3 cursor-ew-resize" },
  { edges: ["left"], className: "inset-y-0 -left-2 w-3 cursor-ew-resize" },
  { edges: ["bottom"], className: "inset-x-0 -bottom-2 h-3 cursor-ns-resize" },
  { edges: ["top"], className: "inset-x-0 -top-2 h-3 cursor-ns-resize" },
  { edges: ["bottom", "right"], className: "-bottom-2 -right-2 h-4 w-4 cursor-nwse-resize" },
  { edges: ["bottom", "left"], className: "-bottom-2 -left-2 h-4 w-4 cursor-nesw-resize" },
  { edges: ["top", "right"], className: "-top-2 -right-2 h-4 w-4 cursor-nesw-resize" },
  { edges: ["top", "left"], className: "-top-2 -left-2 h-4 w-4 cursor-nwse-resize" },
];

/**
 * One movable, resizable panel. `name` keeps each panel's saved layout
 * separate; `homeX` is where it sits (relative to centered) by default
 * and after a double-click reset.
 */
export function usePanelLayout(name: string, homeX = 0) {
  const key = `time-log:panel-layout:${name}`;
  const home: Layout = { width: PANEL_WIDTH, height: null, x: homeX, y: 0 };
  const desktop = useIsDesktop();
  const [layout, setLayout] = useState(() => loadLayout(key, home));
  const frameRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(layout));
  }, [key, layout]);

  function startDrag(e: PointerEvent<HTMLElement>, apply: Drag["apply"]) {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      startX: e.clientX,
      startY: e.clientY,
      start: layout,
      // A fit-content panel starts a height drag from its current height.
      startHeight: layout.height ?? frameRef.current?.offsetHeight ?? MIN_HEIGHT,
      apply,
    };
  }
  const endDrag = () => {
    drag.current = null;
  };

  const onHeader = (e: PointerEvent<HTMLElement> | MouseEvent<HTMLElement>) => {
    const target = e.target;
    return (
      target instanceof Element &&
      !!target.closest("header") &&
      !target.closest("button, a, input, textarea")
    );
  };

  // On the panel frame: drag the header (not its buttons) to move,
  // double-click it to recenter. Moves from the resize handles bubble
  // up here too, so this is the one place a drag is applied.
  const frameProps = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.button === 0 && desktop && onHeader(e)) {
        startDrag(e, (d, dx, dy) => ({ ...d.start, x: d.start.x + dx, y: d.start.y + dy }));
      }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = drag.current;
      if (d) setLayout(clampPosition(d.apply(d, e.clientX - d.startX, e.clientY - d.startY)));
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onDoubleClick: (e: MouseEvent<HTMLElement>) => {
      if (desktop && onHeader(e)) setLayout((l) => ({ ...l, x: home.x, y: 0 }));
    },
  };

  // One handle per edge and corner. Double-click resets what it
  // controls (width for sides, fit-content for top/bottom).
  const resizeHandles = HANDLES.map(({ edges, className }) => ({
    key: edges.join("-"),
    className,
    props: {
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        startDrag(e, (d, dx, dy) => resize(d, edges, dx, dy));
      },
      onDoubleClick: () =>
        setLayout((l) => ({
          ...l,
          ...(edges.includes("left") || edges.includes("right")
            ? { width: home.width, x: home.x }
            : {}),
          ...(edges.includes("top") || edges.includes("bottom") ? { height: null } : {}),
        })),
    },
  }));

  const fixedHeight = desktop && layout.height !== null;

  return {
    frameRef,
    style: desktop
      ? { maxWidth: layout.width, transform: `translate(${layout.x}px, ${layout.y}px)` }
      : undefined,
    frameStyle: fixedHeight ? { height: layout.height ?? undefined } : undefined,
    frameProps,
    resizeHandles,
    // With a set height the body scrolls inside the panel, its header
    // sticks to the panel's top, and `data-fill` lets views stretch to
    // the height (`group-data-[fill]/panel:` classes).
    bodyProps: {
      className: `group/panel flex flex-col px-4 pb-8 sm:px-5 ${
        fixedHeight ? "h-full overflow-y-auto" : ""
      }`,
      style: fixedHeight ? { "--header-top": "0px" } : undefined,
      "data-fill": fixedHeight || undefined,
    },
  };
}
