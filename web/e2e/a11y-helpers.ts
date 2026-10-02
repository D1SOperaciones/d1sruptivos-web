import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** WCAG 2.1 A/AA rule sets (the card's target level). */
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"];

/**
 * Scrolls through the page so every `Reveal` block becomes visible, then
 * waits for their 0.7 s transition. Otherwise axe skips (or misjudges the
 * contrast of) content that is still at opacity 0.
 */
export async function revealAll(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(200, Math.floor(window.innerHeight * 0.6));
    for (let y = 0; y <= document.documentElement.scrollHeight; y += step) {
      window.scrollTo({ top: y, behavior: "instant" });
      await new Promise((r) => setTimeout(r, 60));
    }
    // Under load the observer can miss a block passed in a single step: visit
    // the stragglers one by one.
    for (const el of document.querySelectorAll(".reveal:not(.is-visible)")) {
      el.scrollIntoView({ block: "center", behavior: "instant" });
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  await expect(page.locator(".reveal:not(.is-visible)")).toHaveCount(0);
  // Longest transition (0.7 s) + the largest stagger delay used (~460 ms).
  await page.waitForTimeout(1300);
}

/** Runs axe and fails on any serious/critical violation, listing the nodes. */
export async function expectNoSeriousViolations(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  const report = blocking
    .map(
      (v) =>
        `[${v.impact}] ${v.id}: ${v.help}\n` +
        v.nodes
          .slice(0, 8)
          .map((n) => `   - ${n.target.join(" ")} :: ${n.failureSummary?.split("\n").slice(1, 2).join("")}`)
          .join("\n"),
    )
    .join("\n");
  expect(blocking, `${label}: axe serious/critical violations\n${report}`).toEqual([]);
}

/**
 * Presses Tab until the focused element matches `selector` (keyboard-only
 * navigation, no `.focus()` shortcuts). Returns the number of Tab presses.
 */
export async function tabUntil(page: Page, selector: string, max = 60): Promise<number> {
  for (let i = 1; i <= max; i++) {
    await page.keyboard.press("Tab");
    const hit = await page.evaluate(
      (sel) => document.activeElement?.matches(sel) ?? false,
      selector,
    );
    if (hit) return i;
  }
  throw new Error(`"${selector}" not reached after ${max} Tab presses`);
}

/** Short description of the focused element (for assertions/messages). */
export function activeElementInfo(page: Page) {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      tag: el?.tagName.toLowerCase() ?? "",
      id: el?.id ?? "",
      name: el?.getAttribute("name") ?? "",
      text: (el?.getAttribute("aria-label") ?? el?.textContent ?? "").trim(),
      href: el?.getAttribute("href") ?? "",
    };
  });
}
