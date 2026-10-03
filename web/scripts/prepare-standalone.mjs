// Runs after `next build` (npm "postbuild"). The standalone server
// (.next/standalone/server.js) does not include public/ nor .next/static:
// Next.js expects a CDN to serve them. Copying them next to server.js makes
// the folder self-contained, so `npm run start:standalone` (and any host that
// just runs server.js) serves CSS, JS, fonts and images.
// Hostinger starts this same server; whether or not its pipeline also copies
// them, doing it here is idempotent and harmless.
// Docs: node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md
import { cpSync, existsSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const standalone = path.join(root, ".next", "standalone");

if (!existsSync(path.join(standalone, "server.js"))) {
  console.warn("[prepare-standalone] .next/standalone/server.js not found (output is not standalone?); nothing to copy.");
  process.exit(0);
}

const copies = [
  [path.join(root, "public"), path.join(standalone, "public")],
  [path.join(root, ".next", "static"), path.join(standalone, ".next", "static")],
];

for (const [from, to] of copies) {
  if (!existsSync(from)) continue;
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  console.log(`[prepare-standalone] ${path.relative(root, from)} -> ${path.relative(root, to)}`);
}
