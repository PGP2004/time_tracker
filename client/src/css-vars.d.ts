// The CSS custom properties this app sets from React `style` props,
// so they type-check like any other style.
import "react";

declare module "react" {
  interface CSSProperties {
    /** Hours a day-list row covers; its flex-grow in a filled panel. */
    "--hours"?: number;
    /** Where the sticky header sticks (0 inside a scrolling panel). */
    "--header-top"?: string;
  }
}
