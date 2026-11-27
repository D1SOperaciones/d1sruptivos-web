import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cache } from "react";

interface DecorativeSvgProps {
  /** Path of a trusted SVG inside `public/` (e.g. "/clients/x/isotipo.svg"). */
  src: string;
  className?: string;
}

/**
 * Inlines a decorative SVG from `public/` into the HTML (Server Component,
 * read once at build time for the prerendered pages).
 *
 * Why not <img>: an above-the-fold <img> is an LCP candidate and needs its
 * own request. Inline <svg> markup paints with the HTML, costs no request and
 * is not an LCP image, so the hero's LCP is its text instead.
 *
 * Only for decorative artwork committed to the repo (never user content):
 * the wrapper is aria-hidden and the SVG is not focusable. Class names and
 * ids are prefixed so an SVG's internal <style> (e.g. `.cls-1`) cannot leak
 * to the rest of the page. The SVG fills the wrapper and keeps its aspect
 * ratio centered (the default `xMidYMid meet`, same as `object-contain`).
 */
export default async function DecorativeSvg({ src, className }: DecorativeSvgProps) {
  const markup = await loadSvg(src);
  return (
    <div aria-hidden className={className} dangerouslySetInnerHTML={{ __html: markup }} />
  );
}

const loadSvg = cache(async (src: string): Promise<string> => {
  if (!/^\/[\w./-]+\.svg$/.test(src) || src.includes("..")) {
    throw new Error(`DecorativeSvg: invalid src "${src}"`);
  }
  const raw = await readFile(join(process.cwd(), "public", src), "utf8");
  const prefix = `dsvg-${src.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "")}`;
  return prepareSvg(raw, prefix);
});

function prepareSvg(raw: string, prefix: string): string {
  let svg = raw
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .trim();

  if (!svg.startsWith("<svg") || /<script|\son\w+=|javascript:/i.test(svg)) {
    throw new Error("DecorativeSvg: unexpected SVG content");
  }
  // Without a viewBox the artwork would not scale to the wrapper.
  if (!/^<svg\b[^>]*\sviewBox="/.test(svg)) {
    throw new Error("DecorativeSvg: the SVG needs a viewBox");
  }

  // Scope class names (attributes + selectors inside <style>).
  const classNames = new Set<string>();
  for (const [, list] of svg.matchAll(/\sclass="([^"]*)"/g)) {
    for (const name of list.split(/\s+/)) if (name) classNames.add(name);
  }
  svg = svg.replace(
    /(\sclass=")([^"]*)(")/g,
    (_, open: string, list: string, close: string) =>
      open + list.split(/\s+/).map((n) => (n ? `${prefix}-${n}` : n)).join(" ") + close,
  );
  for (const name of classNames) {
    svg = svg.replace(new RegExp(`\\.${escapeRegExp(name)}(?![\\w-])`, "g"), `.${prefix}-${name}`);
  }

  // Scope ids and their references (gradients, clip paths, masks).
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
  for (const id of ids) {
    const e = escapeRegExp(id);
    svg = svg
      .replace(new RegExp(`(\\sid=")${e}(")`, "g"), `$1${prefix}-${id}$2`)
      .replace(new RegExp(`url\\(#${e}\\)`, "g"), `url(#${prefix}-${id})`)
      .replace(new RegExp(`((?:xlink:)?href=")#${e}(")`, "g"), `$1#${prefix}-${id}$2`);
  }

  // Root element: fill the wrapper, hidden from assistive tech, not focusable.
  const a11y = 'aria-hidden="true" focusable="false"';
  const rootAttrs = svg.match(/^<svg\b([^>]*)>/)?.[1] ?? "";
  const width = rootAttrs.match(/\swidth="([\d.]+)"/)?.[1];
  const height = rootAttrs.match(/\sheight="([\d.]+)"/)?.[1];
  if (width && height) {
    // Same geometry as an <img> of this file with object-contain: the
    // intrinsic width/height set the box that is fitted into the wrapper,
    // and the viewBox is fitted inside that box. A nested <svg> keeps both
    // steps, so the artwork lands on exactly the same pixels.
    return `<svg viewBox="0 0 ${width} ${height}" width="100%" height="100%" ${a11y}>${svg}</svg>`;
  }
  return svg.replace(/^<svg\b([^>]*)>/, (_, attrs: string) => {
    const kept = attrs.replace(/\s(?:width|height|aria-hidden|focusable)="[^"]*"/g, "");
    return `<svg${kept} width="100%" height="100%" ${a11y}>`;
  });
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
