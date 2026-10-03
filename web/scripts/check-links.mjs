#!/usr/bin/env node
/**
 * Broken-link crawler for launch QA. Read-only: only GET/HEAD requests.
 *
 * 1. Seeds the crawl with "/" plus every <loc> of /sitemap.xml (rewritten to
 *    the base URL, so it works on `next start` before DNS exists).
 * 2. Crawls every same-origin HTML page it finds (a[href], plus img/srcset and
 *    link[href] assets) and checks each internal URL: 200 expected; redirects
 *    are reported with their Location. Same-page and cross-page `#anchors`
 *    must exist as an element id on the target page.
 * 3. Lists every external link (wa.me, social networks, client sites...) with
 *    its real status (HEAD, falling back to GET), the pages that use it and a
 *    flag when it fails. mailto:/tel: are listed, not requested.
 *
 * Exit code: 1 if an internal link or anchor is broken, 0 otherwise
 * (external failures are informational: they need human review).
 *
 * Usage (inside web/, with the app running):
 *   npm run qa:links -- --url http://localhost:3500
 *   npm run qa:links -- --url http://localhost:3500 --json
 *   npm run qa:links -- --url http://localhost:3500 --no-external
 *   npm run qa:links -- --url http://localhost:3600 --site https://www.d1sruptivos.com
 */

const args = process.argv.slice(2);
const urlIndex = args.indexOf("--url");
const BASE = new URL(urlIndex >= 0 ? args[urlIndex + 1] : "http://localhost:3000");
const JSON_OUTPUT = args.includes("--json");
const CHECK_EXTERNAL = !args.includes("--no-external");
const TIMEOUT_MS = 15_000;
// Origins treated as "this site" besides the base URL: the local fallback of
// SITE_URL (web/src/lib/site.ts) and any `--site <origin>` given.
const siteIndex = args.indexOf("--site");
const SELF_ORIGINS = new Set(["http://localhost:3000"]);
if (siteIndex >= 0) SELF_ORIGINS.add(new URL(args[siteIndex + 1]).origin);
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 D1S-QA-link-check";

/** @type {Map<string, {status: number|string, location?: string, from: Set<string>, kind: string}>} */
const internal = new Map();
/** @type {Map<string, {status?: number|string, finalUrl?: string, from: Set<string>}>} */
const external = new Map();
/** @type {Map<string, Set<string>>} */
const other = new Map(); // mailto:, tel:
/** @type {{page: string, href: string}[]} */
const anchorRefs = [];
/** @type {Map<string, Set<string>>} page path -> ids */
const pageIds = new Map();

function decodeEntities(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function timedFetch(url, init = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, headers: { "User-Agent": UA, ...init.headers } });
  } finally {
    clearTimeout(timer);
  }
}

function keyOf(url) {
  return url.pathname + url.search;
}

function noteInternal(url, from, kind) {
  const key = keyOf(url);
  const entry = internal.get(key) ?? { status: "pending", from: new Set(), kind };
  entry.from.add(from);
  internal.set(key, entry);
}

function extractLinks(html, pagePath) {
  // Strip inline scripts (RSC payload) so only real markup is parsed.
  const markup = html.replace(/<script[\s\S]*?<\/script>/gi, " ");
  const ids = new Set([...markup.matchAll(/\sid="([^"]+)"/g)].map((m) => decodeEntities(m[1])));
  pageIds.set(pagePath, ids);

  const found = [];
  for (const m of markup.matchAll(/<a\b[^>]*?\shref="([^"]*)"/gi)) found.push({ raw: m[1], kind: "page" });
  for (const m of markup.matchAll(/<img\b[^>]*?\ssrc="([^"]*)"/gi)) found.push({ raw: m[1], kind: "asset" });
  for (const m of markup.matchAll(/\ssrcset="([^"]*)"/gi)) {
    for (const part of decodeEntities(m[1]).split(",")) {
      const src = part.trim().split(/\s+/)[0];
      if (src) found.push({ raw: src, kind: "asset" });
    }
  }
  for (const m of markup.matchAll(/<link\b[^>]*?\shref="([^"]*)"/gi)) found.push({ raw: m[1], kind: "asset" });
  for (const m of markup.matchAll(/<meta\b[^>]*?(?:property|name)="(?:og:image|twitter:image)"[^>]*?content="([^"]*)"/gi)) {
    found.push({ raw: m[1], kind: "asset" });
  }
  return found.map((f) => ({ ...f, raw: decodeEntities(f.raw) }));
}

async function crawl() {
  const queue = ["/"];
  const queued = new Set(queue);

  try {
    const res = await timedFetch(new URL("/sitemap.xml", BASE));
    const xml = await res.text();
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
      const loc = new URL(decodeEntities(m[1]));
      const local = new URL(loc.pathname + loc.search, BASE);
      if (/\.(png|jpe?g|webp|avif|svg)$/i.test(local.pathname)) {
        noteInternal(local, "/sitemap.xml", "asset");
        continue;
      }
      noteInternal(local, "/sitemap.xml", "page");
      if (!queued.has(local.pathname)) {
        queued.add(local.pathname);
        queue.push(local.pathname);
      }
    }
  } catch (error) {
    console.error(`No se pudo leer /sitemap.xml: ${error.message}`);
  }

  while (queue.length > 0 && queued.size < 300) {
    const path = queue.shift();
    let res;
    try {
      res = await timedFetch(new URL(path, BASE), { redirect: "manual" });
    } catch (error) {
      internal.set(path, { status: `ERROR ${error.message}`, from: internal.get(path)?.from ?? new Set(), kind: "page" });
      continue;
    }
    const entry = internal.get(path) ?? { from: new Set(), kind: "page" };
    entry.status = res.status;
    if (res.status >= 300 && res.status < 400) entry.location = res.headers.get("location") ?? "";
    internal.set(path, entry);
    if (!(res.headers.get("content-type") ?? "").includes("text/html")) continue;
    const html = await res.text();

    for (const { raw, kind } of extractLinks(html, path)) {
      if (!raw || raw.startsWith("data:") || raw.startsWith("javascript:")) continue;
      if (/^(mailto|tel|sms):/i.test(raw)) {
        const set = other.get(raw) ?? new Set();
        set.add(path);
        other.set(raw, set);
        continue;
      }
      let url;
      try {
        url = new URL(raw, new URL(path, BASE));
      } catch {
        internal.set(raw, { status: "URL inválida", from: new Set([path]), kind });
        continue;
      }
      if (url.origin !== BASE.origin) {
        if (!/^https?:$/.test(url.protocol)) continue;
        // Absolute links to the site's own origin (canonical, og:url, og:image)
        // are internal links in disguise: check them against the base URL.
        if (SELF_ORIGINS.has(url.origin) || /^(www\.)?d1sruptivos\.com$/i.test(url.hostname)) {
          const local = new URL(url.pathname + url.search, BASE);
          noteInternal(local, path, kind);
          continue;
        }
        const ext = external.get(url.href) ?? { from: new Set() };
        ext.from.add(path);
        external.set(url.href, ext);
        continue;
      }
      if (url.hash && kind === "page") anchorRefs.push({ page: path, href: url.pathname + url.hash });
      noteInternal(url, path, kind);
      const isHtmlCandidate =
        kind === "page" && !url.pathname.startsWith("/_next") && !/\.[a-z0-9]{2,5}$/i.test(url.pathname);
      if (isHtmlCandidate && !queued.has(url.pathname)) {
        queued.add(url.pathname);
        queue.push(url.pathname);
      }
    }
  }

  // Assets and anything not crawled yet (e.g. /_next/image, icons).
  for (const [key, entry] of internal) {
    if (entry.status !== "pending") continue;
    try {
      const res = await timedFetch(new URL(key, BASE), { redirect: "manual" });
      entry.status = res.status;
      if (res.status >= 300 && res.status < 400) entry.location = res.headers.get("location") ?? "";
      await res.arrayBuffer();
    } catch (error) {
      entry.status = `ERROR ${error.message}`;
    }
  }
}

async function checkExternal() {
  const entries = [...external.entries()];
  const worker = async () => {
    while (entries.length > 0) {
      const [href, entry] = entries.shift();
      try {
        let res = await timedFetch(href, { method: "HEAD", redirect: "follow" });
        if ([400, 403, 404, 405, 429, 501].includes(res.status) || res.status >= 500) {
          res = await timedFetch(href, { method: "GET", redirect: "follow" });
          await res.body?.cancel();
        }
        entry.status = res.status;
        entry.finalUrl = res.url;
      } catch (error) {
        entry.status = `ERROR ${error.cause?.code ?? error.message}`;
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}

function brokenAnchors() {
  const broken = [];
  for (const { page, href } of anchorRefs) {
    const url = new URL(href, BASE);
    const id = decodeURIComponent(url.hash.slice(1));
    if (!id) continue;
    const ids = pageIds.get(url.pathname);
    if (!ids) continue; // target not HTML or not crawled: reported by status
    if (!ids.has(id)) broken.push({ page, href });
  }
  return [...new Map(broken.map((b) => [`${b.page} ${b.href}`, b])).values()];
}

function isInternalOk(entry) {
  return entry.status === 200 || (typeof entry.status === "number" && entry.status >= 300 && entry.status < 400);
}

await crawl();
if (CHECK_EXTERNAL) await checkExternal();
const anchors = brokenAnchors();

const result = {
  base: BASE.origin,
  internal: [...internal.entries()].map(([path, e]) => ({ path, kind: e.kind, status: e.status, location: e.location, from: [...e.from].slice(0, 5) })),
  external: [...external.entries()].map(([href, e]) => ({ href, status: e.status ?? "no revisado", finalUrl: e.finalUrl, from: [...e.from] })),
  other: [...other.entries()].map(([href, from]) => ({ href, from: [...from] })),
  brokenAnchors: anchors,
};

const brokenInternal = result.internal.filter((e) => !isInternalOk(e));
const redirects = result.internal.filter((e) => typeof e.status === "number" && e.status >= 300 && e.status < 400);
const failingExternal = result.external.filter(
  (e) => !(typeof e.status === "number" && e.status >= 200 && e.status < 400),
);

if (JSON_OUTPUT) {
  console.log(JSON.stringify(result, null, 2));
} else {
  const pages = result.internal.filter((e) => e.kind === "page");
  const assets = result.internal.filter((e) => e.kind === "asset");
  console.log(`Links internos: ${pages.length} páginas + ${assets.length} assets en ${BASE.origin}`);
  for (const e of pages) console.log(`  ${e.status}  ${e.path}${e.location ? `  -> ${e.location}` : ""}`);
  console.log(`\nAssets internos con error: ${assets.filter((e) => !isInternalOk(e)).length}`);
  for (const e of assets.filter((a) => !isInternalOk(a))) console.log(`  ${e.status}  ${e.path}  (en ${e.from.join(", ")})`);
  console.log(`\nRedirecciones internas: ${redirects.length}`);
  for (const e of redirects) console.log(`  ${e.status}  ${e.path} -> ${e.location}`);
  console.log(`\nAnclas rotas: ${anchors.length}`);
  for (const a of anchors) console.log(`  ${a.href}  (en ${a.page})`);
  console.log(`\nLinks externos: ${result.external.length}${CHECK_EXTERNAL ? "" : " (sin revisar: --no-external)"}`);
  for (const e of result.external) {
    const flag = failingExternal.includes(e) ? "REVISAR" : "ok";
    const final = e.finalUrl && e.finalUrl !== e.href ? `  -> ${e.finalUrl}` : "";
    console.log(`  [${flag}] ${e.status}  ${e.href}${final}`);
    console.log(`        en: ${e.from.join(", ")}`);
  }
  console.log(`\nmailto:/tel: (no se solicitan): ${result.other.length}`);
  for (const e of result.other) console.log(`  ${e.href}  (en ${e.from.length} páginas)`);
  console.log(
    `\nResumen: internos rotos=${brokenInternal.length}, anclas rotas=${anchors.length}, externos a revisar=${failingExternal.length}`,
  );
}

process.exit(brokenInternal.length > 0 || anchors.length > 0 ? 1 : 0);
