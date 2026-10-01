#!/usr/bin/env node
/**
 * Placeholder sweep for launch QA.
 *
 * Scans `src/` for `lorem|tu-dominio|placeholder|TODO|PENDIENTE` and prints a
 * classified report (BLOCKER / ACCEPTABLE). Informational only: always exits 0
 * so it never breaks a build.
 *
 * Ignored on purpose:
 * - the HTML `placeholder="..."` attribute of form fields and Tailwind's
 *   `placeholder:` variant (legit UI, not missing content);
 * - Spanish "todo/Todo" (TODO and PENDIENTE are matched case-sensitively).
 *
 * Usage (inside web/):
 *   npm run scan:placeholders
 *   npm run scan:placeholders -- --json
 *   npm run scan:placeholders -- --url http://localhost:3200   # also crawl rendered HTML
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = join(ROOT, "src");
const TEXT_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".css", ".md", ".json"]);

/** Case-insensitive terms + case-sensitive TODO/PENDIENTE. */
const MATCHERS = [/lorem/i, /tu-dominio/i, /placeholder/i, /\bTODO\b/, /PENDIENTE/];
const IGNORE = [
  /\bplaceholder\s*=\s*["'{]/gi, // <input placeholder="...">
  /\bplaceholder:[\w/[\]-]+/gi, // Tailwind placeholder: variant
];

/**
 * Classification rules, evaluated in order; first match wins.
 * BLOCKER: user-visible filler or fake config that must be fixed before launch.
 * ACCEPTABLE: code-only references (identifiers, comments, tracked TODOs).
 */
const RULES = [
  { level: "blocker", test: /lorem/i, why: "Texto de relleno visible para el usuario." },
  {
    level: "blocker",
    test: /^(?!\s*(\/\/|\/?\*)).*tu-dominio/i,
    why: "Dominio falso en código: rompe canonical, OG, sitemap y metadataBase.",
  },
  {
    level: "acceptable",
    test: /^\s*(\/\/|\/?\*)/,
    why: "Comentario en código; no visible al usuario.",
  },
  {
    level: "blocker",
    test: /\[[^\]]*(PLACEHOLDER|PENDIENTE)[^\]]*\]?/,
    why: "Marcador [PLACEHOLDER]/[PENDIENTE] que se renderiza en el sitio; requiere contenido/asset real.",
  },
  {
    level: "acceptable",
    test: /\b\w*Placeholder\w*\b/,
    why: "Identificador de componente de relleno; aceptable en código (su salida visible ya se reporta aparte).",
  },
  { level: "acceptable", test: /\bTODO\b/, why: "Marcador técnico TODO en código; no visible al usuario." },
];

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (TEXT_EXT.has(extname(name))) out.push(full);
  }
  return out;
}

function clean(line) {
  return IGNORE.reduce((acc, re) => acc.replace(re, ""), line);
}

function matches(line) {
  return MATCHERS.some((re) => re.test(line));
}

function classify(line) {
  for (const rule of RULES) if (rule.test.test(line)) return rule;
  return { level: "blocker", why: "Sin regla específica: revisar manualmente." };
}

function scanSource() {
  const findings = [];
  for (const file of walk(SRC)) {
    readFileSync(file, "utf8")
      .split(/\r?\n/)
      .forEach((raw, i) => {
        const line = clean(raw);
        if (!matches(line)) return;
        const rule = classify(line);
        findings.push({
          source: "src",
          location: `${relative(ROOT, file).split(sep).join("/")}:${i + 1}`,
          level: rule.level,
          why: rule.why,
          text: raw.trim().slice(0, 160),
        });
      });
  }
  return findings;
}

/** Crawls same-origin pages from `/` and scans their visible text. */
async function scanRendered(baseURL) {
  const findings = [];
  const queue = ["/"];
  const seen = new Set(queue);
  // TODO/PENDIENTE are case-sensitive so Spanish "todo" is not reported.
  const VISIBLE = /[Ll][Oo][Rr][Ee][Mm]|tu-dominio|\[[^\]]*(PLACEHOLDER|PENDIENTE)[^\]]*\]|\bTODO\b/g;
  while (queue.length > 0 && seen.size <= 200) {
    const path = queue.shift();
    let html;
    try {
      const res = await fetch(new URL(path, baseURL));
      if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) continue;
      html = await res.text();
    } catch (err) {
      console.error(`No se pudo obtener ${path}: ${err.message}`);
      continue;
    }
    for (const m of html.matchAll(/href="([^"#]+)/g)) {
      const url = new URL(m[1], baseURL);
      if (url.origin !== new URL(baseURL).origin) continue;
      if (/\.(png|jpe?g|webp|svg|ico|css|js|txt|xml|woff2?)$/i.test(url.pathname)) continue;
      if (url.pathname.startsWith("/_next")) continue;
      if (!seen.has(url.pathname)) {
        seen.add(url.pathname);
        queue.push(url.pathname);
      }
    }
    // Strip scripts (RSC payload duplicates content) and tags; keep attribute values for meta/alt.
    const text = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/\bplaceholder="[^"]*"/gi, " ");
    const counts = new Map();
    for (const m of text.matchAll(VISIBLE)) counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
    for (const [hit, n] of counts) {
      findings.push({
        source: "html",
        location: path,
        level: "blocker",
        why: "Aparece en el HTML renderizado (visible o en metadatos).",
        text: `${hit} (x${n})`,
      });
    }
  }
  return findings;
}

const args = process.argv.slice(2);
const urlIndex = args.indexOf("--url");
const baseURL = urlIndex >= 0 ? args[urlIndex + 1] : undefined;

const findings = scanSource();
if (baseURL) findings.push(...(await scanRendered(baseURL)));

if (args.includes("--json")) {
  console.log(JSON.stringify(findings, null, 2));
} else {
  const titles = { blocker: "BLOQUEANTE", acceptable: "ACEPTABLE" };
  console.log(`Barrido de placeholders (${findings.length} coincidencias)\n`);
  for (const level of ["blocker", "acceptable"]) {
    const group = findings.filter((f) => f.level === level);
    console.log(`== ${titles[level]} (${group.length}) ==`);
    for (const f of group) {
      console.log(`  [${f.source}] ${f.location}  ${f.text}`);
      console.log(`      -> ${f.why}`);
    }
    console.log("");
  }
}
process.exit(0);
