#!/usr/bin/env node
/**
 * Launch QA screenshots: full-page captures of the key routes at 375, 768
 * and 1280 px, using the system Google Chrome (no Playwright download).
 * Also prints, per capture, any element that sticks out of the viewport
 * horizontally (a hint for clipped or overflowing content).
 *
 * Output: web/lighthouse/qa/screenshots/<route>-<width>.png (git-ignored).
 *
 * Usage (inside web/, with the app running):
 *   npm run qa:screenshots -- --url http://localhost:3500
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const urlIndex = args.indexOf("--url");
const BASE = urlIndex >= 0 ? args[urlIndex + 1] : "http://localhost:3000";
const OUT = fileURLToPath(new URL("../lighthouse/qa/screenshots/", import.meta.url));
mkdirSync(OUT, { recursive: true });

const ROUTES = [
  ["home", "/"],
  ["cotizar", "/cotizar"],
  ["equipo", "/equipo"],
  ["404", "/qa-ruta-inexistente"],
  ["sunflower-garden", "/portafolio/sunflower-garden"],
  ["comexi", "/portafolio/comexi"],
  ["romero-flower", "/portafolio/romero-flower"],
  ["capital-ferretera", "/portafolio/capital-ferretera"],
];
const VIEWPORTS = [
  { width: 375, height: 812, isMobile: true, hasTouch: true },
  { width: 768, height: 1024, isMobile: false, hasTouch: true },
  { width: 1280, height: 800, isMobile: false, hasTouch: false },
];

/** Scrolls to the bottom so scroll-triggered reveals and lazy images render. */
async function scrollThrough(page) {
  // Real wheel steps (like a visitor): programmatic scrollTo jumps can skip
  // the IntersectionObserver of <Reveal>, leaving sections blank in captures.
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 300) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
}

/** Visible elements whose box crosses the right edge of the viewport. */
async function overflowingElements(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const clippedByAncestor = (el) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (s.overflowX !== "visible" || s.overflow.includes("hidden") || s.overflow.includes("clip")) return true;
      }
      return false;
    };
    const out = [];
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right <= width + 1 && r.left >= -1) continue;
      if (getComputedStyle(el).visibility === "hidden" || el.closest("[aria-hidden='true']")) continue;
      if (clippedByAncestor(el)) continue;
      const label = `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.className).split(" ").slice(0, 3).join(".")}`;
      out.push(`${label} [${Math.round(r.left)}..${Math.round(r.right)}]`);
    }
    return out.slice(0, 10);
  });
}

const browser = await chromium.launch({ channel: "chrome" });
let problems = 0;
for (const viewport of VIEWPORTS) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    isMobile: viewport.isMobile,
    hasTouch: viewport.hasTouch,
    deviceScaleFactor: 1,
  });
  // Returning visitor with "only necessary" cookies: the banner stays closed.
  await context.addCookies([
    { name: "d1s_consent", value: `v1:a0:m0:${Math.floor(Date.now() / 1000)}`, url: BASE, sameSite: "Lax" },
  ]);
  // Never contact Cloudflare from a screenshot run.
  await context.route("https://challenges.cloudflare.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: "" }),
  );
  const page = await context.newPage();
  for (const [name, path] of ROUTES) {
    const response = await page.goto(new URL(path, BASE).href, { waitUntil: "load" });
    await scrollThrough(page);
    const file = join(OUT, `${name}-${viewport.width}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const overflow = await overflowingElements(page);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow.length > 0 || scroll > 0) problems++;
    console.log(
      `${String(response?.status())}  ${name}@${viewport.width}  scrollX+${scroll}  ${overflow.length ? `fuera de viewport: ${overflow.join("; ")}` : "ok"}`,
    );
  }
  await context.close();
}

// First-visit capture with the cookie banner open, on a phone.
{
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto(new URL("/", BASE).href, { waitUntil: "load" });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(OUT, "home-375-banner.png") });
  console.log("captura con banner: home-375-banner.png");
  await context.close();
}

await browser.close();
console.log(`\nCapturas en ${OUT} (${problems} con posibles desbordes)`);
