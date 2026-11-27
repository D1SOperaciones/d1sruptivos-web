#!/usr/bin/env node
// Smoke check of a LIVE deployment (production or staging). Catches the
// costly misconfigurations that a green build cannot see: a production
// server built without APP_ENV=production (robots.txt blocks Google), a
// staging server that can be indexed, a broken apex -> www redirect.
//
// Usage (from web/):
//   node scripts/check-deploy.mjs production https://www.d1sruptivos.com
//   node scripts/check-deploy.mjs staging https://staging.d1sruptivos.com
// Exit code 0 = all checks passed, 1 = at least one failed.
// Used by .github/workflows/deploy-check.yml. Docs: docs/deploy-hostinger.md.

const [envName, rawUrl] = process.argv.slice(2);
if (!["production", "staging"].includes(envName) || !rawUrl) {
  console.error("Usage: node scripts/check-deploy.mjs <production|staging> <https://origin>");
  process.exit(2);
}
const origin = new URL(rawUrl).origin;
const TIMEOUT_MS = 30_000; // Hostinger stops idle apps: the first hit may cold-start.

const failures = [];
function check(ok, label, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures.push(label);
}

async function get(url) {
  return fetch(url, { redirect: "manual", signal: AbortSignal.timeout(TIMEOUT_MS), headers: { "user-agent": "d1s-deploy-check" } });
}

async function run() {
  const home = await get(`${origin}/`);
  check(home.status === 200, "home answers 200", `got ${home.status}`);
  const robotsTag = home.headers.get("x-robots-tag") ?? "";
  const csp = home.headers.get("content-security-policy") ?? "";
  check(csp.includes("upgrade-insecure-requests"), "CSP built for a deployed environment (upgrade-insecure-requests)");
  check(Boolean(home.headers.get("strict-transport-security")), "HSTS header present");

  const robots = await (await get(`${origin}/robots.txt`)).text();
  const cotizar = await get(`${origin}/cotizar`);
  check(cotizar.status === 200, "/cotizar answers 200", `got ${cotizar.status}`);

  if (envName === "production") {
    check(/^Allow: \/\s*$/m.test(robots) && !/^Disallow: \/\s*$/m.test(robots), "robots.txt ALLOWS crawling (APP_ENV=production at build)", robots.replace(/\s+/g, " ").trim());
    check(robots.includes(`Sitemap: ${origin}/sitemap.xml`), "robots.txt points to this origin's sitemap");
    check(!/noindex/i.test(robotsTag), "no X-Robots-Tag noindex", robotsTag || "absent");

    const host = new URL(origin).hostname;
    if (host.startsWith("www.")) {
      const apex = `https://${host.slice(4)}`;
      const r = await get(`${apex}/cotizar?utm_source=check`);
      check(r.status === 301 && r.headers.get("location") === `${origin}/cotizar?utm_source=check`, "apex 301 -> www (path + query kept)", `${r.status} ${r.headers.get("location") ?? ""}`);
      const legacy = await get(`${apex}/contacto`);
      check(legacy.status === 301 && legacy.headers.get("location") === `${origin}/cotizar`, "legacy apex URL -> new www URL in one hop", `${legacy.status} ${legacy.headers.get("location") ?? ""}`);
    }
  } else {
    check(/^Disallow: \/\s*$/m.test(robots), "robots.txt BLOCKS crawling", robots.replace(/\s+/g, " ").trim());
    check(/noindex/i.test(robotsTag) && /nofollow/i.test(robotsTag), "X-Robots-Tag: noindex, nofollow", robotsTag || "absent");
  }

  const http = await get(`http://${new URL(origin).host}/`);
  const location = http.headers.get("location") ?? "";
  check([301, 302, 307, 308].includes(http.status) && location.startsWith("https://"), "http redirects to https (Force HTTPS)", `${http.status} ${location}`);
}

try {
  await run();
} catch (error) {
  check(false, "request failed", error instanceof Error ? error.message : String(error));
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed for ${envName} (${origin}). See docs/deploy-hostinger.md -> "Verificar".`);
  process.exit(1);
}
console.log(`\nAll checks passed for ${envName} (${origin}).`);
