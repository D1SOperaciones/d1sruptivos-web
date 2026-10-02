/**
 * WCAG 2.x relative luminance / contrast helpers (pure, no dependencies).
 * Used to pick a readable text color over a client's `brandColor` without
 * changing the brand color itself.
 */

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** Relative luminance of a `#rrggbb` color. */
export function relativeLuminance(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** Contrast ratio between two `#rrggbb` colors (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Dark (#1a1a1a) or white text, whichever contrasts more with `background`. */
export function readableTextOn(background: string): "#1a1a1a" | "#ffffff" {
  return contrastRatio(background, "#1a1a1a") >= contrastRatio(background, "#ffffff")
    ? "#1a1a1a"
    : "#ffffff";
}
