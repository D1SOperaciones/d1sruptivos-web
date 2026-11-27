#!/usr/bin/env node
/**
 * Regenerates `src/app/favicon.ico` from `public/isotipo.png`.
 *
 * `favicon.ico` cannot be generated with the `icon.tsx` convention, so this
 * one-off script renders the same design as `src/lib/brand-icon.tsx` (white
 * isotipo on a rounded brand-blue tile) at 16/32/48 px in the system Chrome
 * (via the existing @playwright/test devDependency, no extra packages) and
 * packs the PNGs into a multi-size ICO.
 *
 * Usage (inside web/): node scripts/generate-favicon.mjs
 * Run it again only if the isotipo or the brand blue changes.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SOURCE = join(ROOT, "public", "isotipo.png");
const TARGET = join(ROOT, "src", "app", "favicon.ico");
const SIZES = [16, 32, 48];
const BRAND_PRIMARY = "#0000ff";
// Keep in sync with src/lib/brand-icon.tsx.
const MARK_RATIO = 0.72;
const RADIUS_RATIO = 0.22;

const isotipo = `data:image/png;base64,${readFileSync(SOURCE).toString("base64")}`;

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
await page.setContent("<!doctype html><html><body></body></html>");

const pngs = [];
for (const size of SIZES) {
  const base64 = await page.evaluate(
    async ({ size, isotipo, color, markRatio, radiusRatio }) => {
      const img = new Image();
      img.src = isotipo;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(0, 0, size, size, size * radiusRatio);
      ctx.fill();
      const mark = size * markRatio;
      ctx.drawImage(img, (size - mark) / 2, (size - mark) / 2, mark, mark);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    { size, isotipo, color: BRAND_PRIMARY, markRatio: MARK_RATIO, radiusRatio: RADIUS_RATIO },
  );
  pngs.push({ size, data: Buffer.from(base64, "base64") });
}
await browser.close();

// ICO container: ICONDIR (6 bytes) + ICONDIRENTRY (16 bytes each) + PNG payloads.
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(pngs.length, 4);

let offset = 6 + 16 * pngs.length;
const entries = pngs.map(({ size, data }) => {
  const entry = Buffer.alloc(16);
  entry.writeUInt8(size >= 256 ? 0 : size, 0); // width
  entry.writeUInt8(size >= 256 ? 0 : size, 1); // height
  entry.writeUInt8(0, 2); // palette colors
  entry.writeUInt8(0, 3); // reserved
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bits per pixel
  entry.writeUInt32LE(data.length, 8);
  entry.writeUInt32LE(offset, 12);
  offset += data.length;
  return entry;
});

writeFileSync(TARGET, Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]));
console.log(`Wrote ${TARGET} (${SIZES.join(", ")} px)`);
