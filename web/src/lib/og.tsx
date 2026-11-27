import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { CaseStudy } from "@/lib/data";
import { BRAND_BG_DARK, BRAND_PRIMARY, SITE_NAME, SITE_TAGLINE } from "@/lib/seo";

/**
 * Shared building blocks for the `opengraph-image` routes (rendered with
 * `ImageResponse` from `next/og`, Node.js runtime, at build time).
 */

export const OG_SIZE = { width: 1200, height: 630 } as const;
export const OG_CONTENT_TYPE = "image/png";

const DARK_TEXT = BRAND_BG_DARK;
const LIGHT_TEXT = "#ffffff";

/** Reads a file from `public/` (path relative to it, with or without a leading slash). */
function readPublic(path: string): Promise<Buffer> {
  return readFile(join(process.cwd(), "public", path.replace(/^\/+/, "")));
}

function mimeFor(path: string): string {
  if (path.endsWith(".svg")) return "image/svg+xml";
  if (path.endsWith(".png")) return "image/png";
  if (path.endsWith(".jpg") || path.endsWith(".jpeg")) return "image/jpeg";
  throw new Error(`Unsupported OG asset type: ${path}`);
}

function toDataUri(mime: string, data: Buffer | string): string {
  const buffer = typeof data === "string" ? Buffer.from(data) : data;
  return `data:${mime};base64,${buffer.toString("base64")}`;
}

/** Replaces every solid fill/stroke color of an SVG with `color` (keeps `none`). */
function recolorSvg(svg: string, color: string): string {
  return svg.replace(
    /(fill|stroke)(=")(?!none")[^"]*"/g,
    (_match, attr: string, eq: string) => `${attr}${eq}${color}"`,
  );
}

/**
 * Loads a `public/` image as a data URI usable in `<img src>` inside
 * `ImageResponse`. SVGs can be recolored (e.g. forced to white on a dark
 * brand panel); rasters are returned as-is.
 */
export async function loadPublicImage(
  path: string,
  options: { recolor?: string } = {},
): Promise<string> {
  const mime = mimeFor(path);
  const data = await readPublic(path);
  if (mime === "image/svg+xml" && options.recolor) {
    return toDataUri(mime, recolorSvg(data.toString("utf-8"), options.recolor));
  }
  return toDataUri(mime, data);
}

export interface OgLogo {
  src: string;
  /** Intrinsic size, used to keep the aspect ratio when fitting the logo. */
  width: number;
  height: number;
}

function svgSize(svg: string): { width: number; height: number } {
  const viewBox = /viewBox="\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(svg);
  if (viewBox) return { width: Number(viewBox[1]), height: Number(viewBox[2]) };
  const width = /<svg[^>]*\swidth="([\d.]+)"/.exec(svg);
  const height = /<svg[^>]*\sheight="([\d.]+)"/.exec(svg);
  if (width && height) return { width: Number(width[1]), height: Number(height[1]) };
  throw new Error("SVG without viewBox or width/height");
}

function pngSize(png: Buffer): { width: number; height: number } {
  // PNG signature (8 bytes) + IHDR length/type (8 bytes), then width/height.
  if (png.length < 24 || png.readUInt32BE(12) !== 0x49484452) {
    throw new Error("Invalid PNG header");
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

/**
 * Loads a case-study logo honoring `brandLogoTreatment` (SVGs are recolored;
 * raster logos are used as-is). Throws if the logo is missing or unreadable,
 * so callers can fall back to the client name as text.
 */
export async function loadCaseStudyLogo(project: CaseStudy): Promise<OgLogo> {
  if (!project.logo) throw new Error("No logo");
  const data = await readPublic(project.logo);
  const mime = mimeFor(project.logo);

  if (mime === "image/svg+xml") {
    const raw = data.toString("utf-8");
    const recolor =
      project.brandLogoTreatment === "white"
        ? "#ffffff"
        : project.brandLogoTreatment === "black"
          ? "#000000"
          : undefined;
    const svg = recolor ? recolorSvg(raw, recolor) : raw;
    return { src: toDataUri(mime, svg), ...svgSize(raw) };
  }

  if (mime === "image/png") {
    return { src: toDataUri(mime, data), ...pngSize(data) };
  }

  throw new Error(`Unsupported logo type: ${project.logo}`);
}

/** D1SRUPTIVOS brain isotipo (white source SVG), recolored to `color`. */
export function loadBrandMark(color: string = LIGHT_TEXT): Promise<string> {
  return loadPublicImage("/cerebro-blanco.svg", { recolor: color });
}


function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full =
    value.length === 3
      ? value
          .split("")
          .map((c) => c + c)
          .join("")
      : value;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** WCAG relative luminance of a hex color. */
function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Picks dark or light text, whichever has the higher contrast on `background`. */
export function readableTextColor(background: string): string {
  return contrastRatio(background, DARK_TEXT) >= contrastRatio(background, LIGHT_TEXT)
    ? DARK_TEXT
    : LIGHT_TEXT;
}

/** Generic brand card (dark background, brain mark, heading + tagline). */
export function BrandCard({
  markSrc,
  heading,
  subheading,
}: {
  markSrc: string;
  heading: string;
  subheading: string;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND_BG_DARK,
        backgroundImage: `radial-gradient(60% 50% at 50% 0%, rgba(0,0,255,0.35) 0%, rgba(0,0,255,0) 100%)`,
        gap: 28,
        padding: 64,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={markSrc} width={150} height={127} alt="" />
      <div
        style={{
          fontSize: 76,
          fontWeight: 700,
          color: LIGHT_TEXT,
          letterSpacing: 2,
          textAlign: "center",
          textTransform: "uppercase",
        }}
      >
        {heading}
      </div>
      <div style={{ fontSize: 34, color: LIGHT_TEXT, textAlign: "center" }}>{subheading}</div>
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          width: "100%",
          height: 12,
          background: BRAND_PRIMARY,
        }}
      />
    </div>
  );
}

export const DEFAULT_OG_HEADING = SITE_NAME;
export const DEFAULT_OG_SUBHEADING = SITE_TAGLINE;
