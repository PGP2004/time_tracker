import type { ReactNode } from "react";
import { usePanelLayout } from "../panelLayout";

/**
 * One terminal panel: the bordered black box everything sits in. On
 * desktop, drag its header to move it and an edge or corner to resize
 * it (double-click resets); its layout is saved under `name`. Panels
 * are laid out centered and then offset, starting at `homeX`.
 */
export function Panel({
  name,
  homeX,
  children,
}: {
  name: string;
  homeX?: number;
  children: ReactNode;
}) {
  const panel = usePanelLayout(name, homeX);
  return (
    <main
      className="relative z-10 mx-auto w-full px-3 pb-4 pt-[env(safe-area-inset-top)] sm:px-4 sm:[grid-area:1_/_1]"
      style={panel.style}
    >
      <div
        ref={panel.frameRef}
        className="relative mt-3 border-2 border-[var(--box)] bg-black sm:[&_header]:cursor-move sm:[&_header_button]:cursor-pointer"
        style={panel.frameStyle}
        {...panel.frameProps}
      >
        {panel.resizeHandles.map((h) => (
          <div
            key={h.key}
            aria-hidden
            className={`absolute z-20 hidden touch-none hover:bg-[rgba(130,170,255,0.35)] sm:block ${h.className}`}
            {...h.props}
          />
        ))}
        <div {...panel.bodyProps}>{children}</div>
      </div>
    </main>
  );
}
