#!/usr/bin/env node
/**
 * Resizes and recompresses the raster originals in `public/clients/**` so the
 * repo, the first request to `/_next/image` and the optimizer on Vercel do
 * not have to deal with 5–17 MB camera / mockup exports.
 *
 *  - JPEG  -> long side <= 2400 px, mozjpeg q82, EXIF orientation applied,
 *             metadata stripped (no GPS / camera data in public files).
 *  - PNG with real transparency -> WebP (alpha kept) if it is a large
 *    mockup; small PNG logos stay PNG (palette-quantized, <= 1600 px).
 *  - PNG without transparency -> WebP q85 (renamed; update data.ts).
 *
 * Idempotent: a file that is already within the size limits and under its
 * byte budget is skipped, so running it twice does not re-encode (and degrade)
 * anything. Sources are read fully into memory before being overwritten.
 *
 * `sharp` is not a direct dependency: it ships with Next.js (optional
 * dependency used by the image optimizer), so no extra package is installed.
 *
 * Usage (inside web/):
 *   node scripts/optimize-images.mjs            # optimize in place
 *   node scripts/optimize-images.mjs --dry-run  # only report
 */
import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

let sharp;
try {
  sharp = (await import("sharp")).default;
} catch {
  console.error("sharp is not installed (it comes with `next`). Run `npm ci` inside web/ first.");
  process.exit(1);
}

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIR = join(ROOT, "public", "clients");
const DRY_RUN = process.argv.includes("--dry-run");

const MAX_PHOTO_SIDE = 2400;
const MAX_LOGO_SIDE = 1600;
/** Files below this size and within the limits are left untouched. */
const PHOTO_BUDGET = 900 * 1024;
const LOGO_BUDGET = 80 * 1024;
/** PNGs larger than this (bytes) are treated as mockups/photos, not logos. */
const LOGO_MAX_BYTES = 500 * 1024;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const kb = (bytes) => `${(bytes / 1024).toFixed(0)} KB`;
const renamed = [];
let totalBefore = 0;
let totalAfter = 0;

for (const file of walk(DIR)) {
  const ext = extname(file).toLowerCase();
  if (![".jpg", ".jpeg", ".png"].includes(ext)) continue;

  const input = readFileSync(file);
  const meta = await sharp(input).metadata();
  const longSide = Math.max(meta.width ?? 0, meta.height ?? 0);
  const rel = relative(ROOT, file).replaceAll("\\", "/");
  totalBefore += input.length;

  let output;
  let target = file;

  if (ext === ".png" && input.length <= LOGO_MAX_BYTES) {
    // Logo: keep PNG (transparency, used as CSS mask in ClientMarquee).
    if (longSide <= MAX_LOGO_SIDE && input.length <= LOGO_BUDGET) {
      console.log(`skip  ${rel} (${meta.width}x${meta.height}, ${kb(input.length)})`);
      totalAfter += input.length;
      continue;
    }
    output = await sharp(input)
      .resize({ width: MAX_LOGO_SIDE, height: MAX_LOGO_SIDE, fit: "inside", withoutEnlargement: true })
      .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 })
      .toBuffer();
  } else if (ext === ".png") {
    // Mockup: WebP keeps the alpha channel at a fraction of the PNG size.
    target = file.slice(0, -ext.length) + ".webp";
    output = await sharp(input)
      .resize({ width: MAX_PHOTO_SIDE, height: MAX_PHOTO_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85, alphaQuality: 90, effort: 6, smartSubsample: true })
      .toBuffer();
  } else {
    if (longSide <= MAX_PHOTO_SIDE && input.length <= PHOTO_BUDGET) {
      console.log(`skip  ${rel} (${meta.width}x${meta.height}, ${kb(input.length)})`);
      totalAfter += input.length;
      continue;
    }
    output = await sharp(input)
      .rotate() // apply EXIF orientation before metadata is stripped
      .resize({ width: MAX_PHOTO_SIDE, height: MAX_PHOTO_SIDE, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 82, mozjpeg: true, progressive: true })
      .toBuffer();
  }

  // Never replace a file with a bigger one (unless the format changes).
  if (target === file && output.length >= input.length) {
    console.log(`keep  ${rel} (re-encode would not be smaller)`);
    totalAfter += input.length;
    continue;
  }

  const outMeta = await sharp(output).metadata();
  const relTarget = relative(ROOT, target).replaceAll("\\", "/");
  console.log(
    `${DRY_RUN ? "would" : "done "} ${rel} ${meta.width}x${meta.height} ${kb(input.length)} -> ${relTarget} ${outMeta.width}x${outMeta.height} ${kb(output.length)}`,
  );
  totalAfter += output.length;

  if (!DRY_RUN) {
    writeFileSync(target, output);
    if (target !== file) {
      unlinkSync(file);
      renamed.push([rel, relTarget]);
    }
  }
}

console.log(`\nTotal: ${kb(totalBefore)} -> ${kb(totalAfter)}`);
if (renamed.length) {
  console.log("\nRenamed files (update the paths in src/lib/data.ts):");
  for (const [from, to] of renamed) console.log(`  /${from.replace(/^public\//, "")} -> /${to.replace(/^public\//, "")}`);
}
