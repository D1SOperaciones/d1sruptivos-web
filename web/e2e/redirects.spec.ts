import { existsSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LEGACY_REDIRECTS } from "../src/lib/legacy-redirects";
import { TEAM_PAGE_ENABLED } from "../src/lib/features";

/**
 * 301 redirects from the previous sites (docs/redirecciones-301.md).
 * HTTP-only checks (`maxRedirects: 0`): run once, in the desktop project.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "HTTP checks run once (desktop project)");
});

/** Explicit expectations, independent from the table under test. */
const EXPECTED: Record<string, string> = {
  "/home": "/",
  "/nosotros": "/#nosotros",
  "/servicios": "/#servicios",
  "/casos-de-éxito": "/#portafolio",
  "/casos-de-exito": "/#portafolio",
  "/contacto": "/cotizar",
  "/termsprivacy": "/aviso-de-privacidad",
  "/contact": "/cotizar",
  "/team": TEAM_PAGE_ENABLED ? "/equipo" : "/",
  "/members": "/",
  "/photo-albums": "/",
  "/limones": "/",
};

/** Routes of the new site that must never be redirected. */
const LIVE_ROUTES = [
  "/",
  "/cotizar",
  ...(TEAM_PAGE_ENABLED ? ["/equipo"] : []),
  "/aviso-de-privacidad",
  "/terminos",
  "/portafolio/sunflower-garden",
  "/sitemap.xml",
  "/robots.txt",
];

function locationPath(location: string | undefined, baseURL: string): string {
  expect(location, "Location header").toBeTruthy();
  const url = new URL(location ?? "", baseURL);
  return `${url.pathname}${url.search}${url.hash}`;
}

test("the redirect table matches the documented expectations", () => {
  const table = Object.fromEntries(LEGACY_REDIRECTS.map((r) => [r.source, r.destination]));
  expect(table).toEqual(EXPECTED);
});

test.describe("legacy URLs answer 301 with the right Location", () => {
  for (const [source, destination] of Object.entries(EXPECTED)) {
    test(`${source} -> ${destination}`, async ({ request, baseURL }) => {
      const res = await request.get(encodeURI(source), { maxRedirects: 0 });
      expect(res.status()).toBe(301);
      expect(locationPath(res.headers()["location"], baseURL!)).toBe(destination);
    });
  }
});

test.describe("matching variants", () => {
  test("case-insensitive: /Contacto and /TEAM", async ({ request, baseURL }) => {
    for (const [source, destination] of [
      ["/Contacto", "/cotizar"],
      ["/TEAM", TEAM_PAGE_ENABLED ? "/equipo" : "/"],
      ["/Home", "/"],
    ]) {
      const res = await request.get(source, { maxRedirects: 0 });
      expect(res.status(), source).toBe(301);
      expect(locationPath(res.headers()["location"], baseURL!)).toBe(destination);
    }
  });

  test("lowercase percent-encoding of é also matches", async ({ request, baseURL }) => {
    const res = await request.get("/casos-de-%c3%a9xito", { maxRedirects: 0 });
    expect(res.status()).toBe(301);
    expect(locationPath(res.headers()["location"], baseURL!)).toBe("/#portafolio");
  });

  test("query strings (UTM) are preserved", async ({ request, baseURL }) => {
    const res = await request.get("/contacto?utm_source=old-site&utm_medium=link", {
      maxRedirects: 0,
    });
    expect(res.status()).toBe(301);
    expect(locationPath(res.headers()["location"], baseURL!)).toBe(
      "/cotizar?utm_source=old-site&utm_medium=link",
    );
  });

  test("trailing slash: Next strips it (308), then the 301 applies", async ({ request, baseURL }) => {
    const first = await request.get("/contacto/", { maxRedirects: 0 });
    expect(first.status()).toBe(308);
    const next = locationPath(first.headers()["location"], baseURL!);
    expect(next).toBe("/contacto");
    const second = await request.get(next, { maxRedirects: 0 });
    expect(second.status()).toBe(301);
    expect(locationPath(second.headers()["location"], baseURL!)).toBe("/cotizar");
  });

  test("following the chain ends on a 200 page", async ({ request }) => {
    for (const source of ["/contacto/", "/team", "/termsprivacy", "/nosotros"]) {
      const res = await request.get(source);
      expect(res.status(), source).toBe(200);
    }
  });
});

test("no redirect source shadows a page of the new site", () => {
  for (const { source } of LEGACY_REDIRECTS) {
    const dir = path.join(__dirname, "..", "src", "app", ...source.split("/").filter(Boolean));
    expect(existsSync(dir), `src/app${source} exists`).toBe(false);
  }
});

test("routes of the new site are not redirected", async ({ request }) => {
  for (const path of LIVE_ROUTES) {
    const res = await request.get(path, { maxRedirects: 0 });
    expect(res.status(), path).toBe(200);
  }
});

/**
 * Raw GET with a custom Host header (the browser-like clients do not let us
 * fake it). Returns status and Location without following redirects.
 */
function getWithHost(baseURL: string, path: string, host: string): Promise<{ status: number; location?: string }> {
  const { hostname, port } = new URL(baseURL);
  return new Promise((resolve, reject) => {
    const req = http.get({ hostname, port, path, headers: { host } }, (res) => {
      res.resume();
      resolve({ status: res.statusCode ?? 0, location: res.headers.location });
    });
    req.on("error", reject);
  });
}

test.describe("apex -> www (host-based 301, src/lib/host-redirects.ts)", () => {
  const WWW = "https://www.d1sruptivos.com";

  test("any path on the apex keeps path and query on www", async ({ baseURL }) => {
    for (const [path, expected] of [
      // Next emits the bare origin for "/" (same URL for browsers and Google).
      ["/", WWW],
      ["/cotizar", `${WWW}/cotizar`],
      ["/portafolio/sunflower-garden?utm_source=ig", `${WWW}/portafolio/sunflower-garden?utm_source=ig`],
    ]) {
      const res = await getWithHost(baseURL!, path, "d1sruptivos.com");
      expect(res.status, path).toBe(301);
      expect(res.location, path).toBe(expected);
    }
  });

  test("legacy paths on the apex go to the new www URL in ONE hop", async ({ baseURL }) => {
    for (const [source, destination] of Object.entries(EXPECTED)) {
      const res = await getWithHost(baseURL!, encodeURI(source), "d1sruptivos.com");
      expect(res.status, source).toBe(301);
      expect(res.location, source).toBe(`${WWW}${destination}`);
    }
    const utm = await getWithHost(baseURL!, "/contacto?utm_source=old", "d1sruptivos.com");
    expect(utm.location).toBe(`${WWW}/cotizar?utm_source=old`);
  });

  test("www and staging hosts are not redirected", async ({ baseURL }) => {
    for (const host of ["www.d1sruptivos.com", "staging.d1sruptivos.com"]) {
      const res = await getWithHost(baseURL!, "/", host);
      expect(res.status, host).toBe(200);
    }
  });
});
