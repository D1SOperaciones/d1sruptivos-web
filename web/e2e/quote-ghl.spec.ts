import { randomInt, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import { serviceOptions } from "../src/lib/data";
import { quoteRequestSchema, type QuoteRequest } from "../src/lib/quote-schema";
import type { SmtpConfig } from "../src/lib/quote/config";
import { buildGhlPayload } from "../src/lib/quote/crm";
import { deliverLead } from "../src/lib/quote/deliver";
import { fallbackNotice, safeHeaderValue, sendFallbackEmail, type FallbackReason } from "../src/lib/quote/email";
import {
  GHL_API_VERSION,
  GHL_RETURNING_LEAD_TAG,
  buildGhlTags,
  resetGhlCustomFieldCache,
  sendLeadToGhlApi,
  tagSlug,
  type GhlApiConfig,
  type QuoteLead,
} from "../src/lib/quote/ghl-api";
import { handleQuote } from "../src/lib/quote/handler";
import {
  FAKE_CONTACT_ID,
  FAKE_LOCATION_ID,
  FAKE_PIPELINE_ID,
  FAKE_STAGE_ID,
  captureLogs,
  defaultGhlState,
  sendJson,
  startFakeGhl,
  startFakeSmtp,
  startHttpStub,
} from "./ghl-fakes";

/**
 * Unit / integration tests of the GoHighLevel delivery chain, without
 * network: GHL API, webhook and SMTP are local fakes (e2e/ghl-fakes.ts).
 * Only the "desktop" project runs them.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
  resetGhlCustomFieldCache();
});

const TOKEN = "pit-fake-token-never-logged-0123456789";
const GHL: GhlApiConfig = {
  token: TOKEN,
  locationId: FAKE_LOCATION_ID,
  pipelineId: FAKE_PIPELINE_ID,
  pipelineStageId: FAKE_STAGE_ID,
};
const SITE = "https://www.d1sruptivos.com";
/** Two real options of the form (data.ts may be re-worded by the content team). */
const SERVICES = serviceOptions.slice(0, 2);
const FAST = { backoffMs: 20, timeoutMs: 1000, deadlineMs: 4000 };

/**
 * Stand-in for the React Email render: the Playwright runner compiles JSX for
 * component testing, so the real template cannot render here (it is checked
 * against a real `next start` instead, see docs/cotizar-backend.md).
 */
const fakeRender = async (lead: QuoteLead, reason: FallbackReason) => ({
  html: `<p>${fallbackNotice(reason)}</p>`,
  text: `${fallbackNotice(reason)}
${lead.quote.idempotencyKey}`,
});

const PII = {
  name: "Prospecto Pérez García",
  company: "Empresa GHL",
  email: "prospecto@example.com",
  phone: "81 1234 5678",
  message: "Mensaje secreto del prospecto con detalles del proyecto.",
};

function payload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...PII,
    services: SERVICES,
    budget: "",
    idempotencyKey: randomUUID(),
    turnstileToken: "XXXX.DUMMY.TOKEN.XXXX",
    qf_extra: "",
    elapsedMs: 8000,
    attribution: {
      utmSource: "Google Ads",
      utmMedium: "cpc",
      utmCampaign: "lanzamiento",
      landingPage: "/portafolio/sunflower-garden",
      referrer: "https://www.google.com/search?q=prospecto@example.com",
    },
    ...overrides,
  };
}

function quoteOf(overrides: Record<string, unknown> = {}): QuoteRequest {
  return quoteRequestSchema.parse(payload(overrides));
}

function leadOf(quote: QuoteRequest = quoteOf()): QuoteLead {
  return { quote, submittedAt: new Date("2026-10-01T18:00:00.000Z"), siteUrl: SITE, pageUrl: `${SITE}/cotizar` };
}

/* -------------------------------------------------------------------------- */

test.describe("shared schema: attribution", () => {
  test("keeps clean values, strips the referrer query and drops junk without rejecting the lead", () => {
    const quote = quoteOf({
      attribution: {
        utmSource: "  Google\r\nAds  ",
        gclid: "Cj0KCQ-abc_123.x",
        fbclid: "<script>",
        landingPage: "https://evil.example/x",
        referrer: "https://user:pw@evil.example/",
      },
    });
    expect(quote.attribution).toEqual({ utmSource: "Google Ads", gclid: "Cj0KCQ-abc_123.x" });

    expect(quoteOf().attribution?.referrer).toBe("https://www.google.com/search");
    expect(quoteOf({ attribution: { utmSource: "x".repeat(400) } }).attribution?.utmSource).toHaveLength(150);
    // Unknown key or wrong type: attribution dropped, lead still valid.
    expect(quoteOf({ attribution: { utmSource: "a", isAdmin: true } }).attribution).toBeUndefined();
    expect(quoteOf({ attribution: "nope" }).attribution).toBeUndefined();
    expect(quoteOf({ attribution: undefined }).attribution).toBeUndefined();
    // Top level stays strict.
    expect(quoteRequestSchema.safeParse(payload({ utm_source: "x" })).success).toBe(false);
  });

  test("tags: web, cotizar and a slugged utm source", () => {
    expect(buildGhlTags(quoteOf())).toEqual(["web", "cotizar", "utm:google-ads"]);
    expect(buildGhlTags(quoteOf({ attribution: undefined }))).toEqual(["web", "cotizar"]);
    expect(tagSlug("Fácebook / Insta!!")).toBe("facebook-insta");
    expect(tagSlug("<>")).toBe("");
  });
});

test.describe("GHL API v2 client", () => {
  test("upsert + opportunity with the exact payloads, auth and Version headers", async () => {
    const ghl = await startFakeGhl();
    try {
      const lead = leadOf(quoteOf({ budget: "" }));
      const result = await sendLeadToGhlApi(GHL, lead, { ...FAST, baseUrl: ghl.baseUrl });
      expect(result).toMatchObject({
        contactId: FAKE_CONTACT_ID,
        contactCreated: true,
        opportunity: "created",
        unmappedFields: [],
      });

      expect(ghl.requests.map((r) => `${r.method} ${r.path}`)).toEqual([
        `GET /locations/${FAKE_LOCATION_ID}/customFields`,
        "POST /contacts/upsert",
        "POST /opportunities/",
      ]);
      for (const req of ghl.requests) {
        expect(req.headers.authorization).toBe(`Bearer ${TOKEN}`);
        expect(req.headers.version).toBe(GHL_API_VERSION);
        expect(req.headers.accept).toBe("application/json");
      }
      expect(ghl.requests[0].query).toEqual({ model: "contact" });

      expect(ghl.requests[1].body).toEqual({
        locationId: FAKE_LOCATION_ID,
        firstName: "Prospecto",
        lastName: "Pérez García",
        name: PII.name,
        email: PII.email,
        phone: "+528112345678",
        companyName: PII.company,
        source: "Sitio web · /cotizar",
        customFields: [
          { id: "cfServices0000000001", field_value: SERVICES },
          { id: "cfMessage00000000001", field_value: PII.message },
          { id: "cfUtmSource000000001", field_value: "Google Ads" },
          { id: "cfUtmMedium000000001", field_value: "cpc" },
          { id: "cfUtmCampaign0000001", field_value: "lanzamiento" },
          { id: "cfLanding00000000001", field_value: `${SITE}/portafolio/sunflower-garden` },
          { id: "cfReferrer0000000001", field_value: "https://www.google.com/search" },
        ],
      });
      // Tags are NOT sent on upsert (they would replace the contact's tags).
      expect(ghl.requests[1].body).not.toHaveProperty("tags");

      expect(ghl.requests[2].body).toEqual({
        pipelineId: FAKE_PIPELINE_ID,
        locationId: FAKE_LOCATION_ID,
        name: "Web · Empresa GHL",
        pipelineStageId: FAKE_STAGE_ID,
        status: "open",
        contactId: FAKE_CONTACT_ID,
      });
      expect(ghl.requests[2].body).not.toHaveProperty("monetaryValue");

      // Follow-up (after the response): tags merge + note with the full request.
      expect(await result.followUp()).toEqual([]);
      const tags = ghl.requests.find((r) => r.path === `/contacts/${FAKE_CONTACT_ID}/tags`);
      expect(tags?.body).toEqual({ tags: ["web", "cotizar", "utm:google-ads"] });
      const note = ghl.requests.find((r) => r.path === `/contacts/${FAKE_CONTACT_ID}/notes`);
      const noteBody = (note?.body as { body: string }).body;
      expect(noteBody).toContain(PII.message);
      expect(noteBody).toContain(lead.quote.idempotencyKey);
      expect(noteBody).toContain("utm_source: Google Ads");
      expect(noteBody).toContain("Presupuesto: No indicado");
    } finally {
      await ghl.close();
    }
  });

  test("custom field ids are cached per instance", async () => {
    const ghl = await startFakeGhl();
    try {
      await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(ghl.requests.filter((r) => r.path.endsWith("/customFields"))).toHaveLength(1);
    } finally {
      await ghl.close();
    }
  });

  test("custom fields lookup failure is not fatal: contact and opportunity are still created", async () => {
    const ghl = await startFakeGhl({ ...defaultGhlState(), failures: { customFields: [403] } });
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(result.opportunity).toBe("created");
      expect(result.warnings.join(" ")).toContain("custom_fields failed: HTTP 403");
      expect((ghl.requests[1].body as { customFields: unknown[] }).customFields).toEqual([]);
      expect(result.unmappedFields).toContain("contact.mensaje");
    } finally {
      await ghl.close();
    }
  });

  test("an existing contact with a recent open opportunity reuses it (no duplicate)", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.existingOpportunities.push({
      id: "OppExisting000000001",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: new Date(Date.now() - 60_000).toISOString(),
    });
    const ghl = await startFakeGhl(state);
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(result).toMatchObject({ opportunity: "reused", opportunityId: "OppExisting000000001" });
      const search = ghl.requests.find((r) => r.path === "/opportunities/search");
      expect(search?.query).toEqual({
        location_id: FAKE_LOCATION_ID,
        pipeline_id: FAKE_PIPELINE_ID,
        contact_id: FAKE_CONTACT_ID,
        status: "open",
        limit: "20",
      });
      expect(ghl.requests.filter((r) => r.path === "/opportunities/")).toHaveLength(0);
    } finally {
      await ghl.close();
    }
  });

  test("an old open opportunity (> 24 h) does not block a new one", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.existingOpportunities.push({
      id: "OppOld00000000000001",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: new Date(Date.now() - 3 * 24 * 3600_000).toISOString(),
    });
    const ghl = await startFakeGhl(state);
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(result.opportunity).toBe("created");
    } finally {
      await ghl.close();
    }
  });

  test("a 'duplicate opportunity' refusal reuses the open one once the search index catches up", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.refuseDuplicateOpportunities = true;
    state.searchMisses = 2; // first search (pre-create) and first retry miss it
    state.existingOpportunities.push({
      id: "OppIndexLag000000001",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: new Date(Date.now() - 5_000).toISOString(),
    });
    const ghl = await startFakeGhl(state);
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      // Same request seen twice (index lag), not a returning lead: no extra alert.
      expect(result).toMatchObject({ opportunity: "reused", opportunityId: "OppIndexLag000000001", returningLead: false });
      expect(await result.followUp()).toEqual([]);
      expect(ghl.requests.some((r) => r.method === "DELETE")).toBe(false);
      expect(
        ghl.requests.filter((r) => r.path.endsWith("/tags")).map((r) => r.body),
      ).not.toContainEqual({ tags: [GHL_RETURNING_LEAD_TAG] });
      expect(result.warnings.join(" ")).toContain("duplicate opportunity");
      expect(ghl.requests.filter((r) => r.path === "/opportunities/")).toHaveLength(1);
      expect(ghl.requests.filter((r) => r.path === "/opportunities/search")).toHaveLength(3);
    } finally {
      await ghl.close();
    }
  });

  test("a 'duplicate opportunity' refusal reuses an OLD open opportunity (> 24 h) too", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.refuseDuplicateOpportunities = true;
    state.existingOpportunities.push({
      id: "OppOldOpen0000000001",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: new Date(Date.now() - 10 * 24 * 3600_000).toISOString(),
    });
    const ghl = await startFakeGhl(state);
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(result).toMatchObject({ opportunity: "reused", opportunityId: "OppOldOpen0000000001", returningLead: true });
      expect(result.warnings.join(" ")).toContain(GHL_RETURNING_LEAD_TAG);
      expect(ghl.requests.some((r) => r.path.endsWith("/tags"))).toBe(false); // only in the follow-up

      // Follow-up: normal tags + note, THEN remove and re-add the returning tag
      // (so "Contact Tag Added" fires even if the tag was left on the contact).
      expect(await result.followUp()).toEqual([]);
      const tagCalls = ghl.requests.filter((r) => r.path === `/contacts/${FAKE_CONTACT_ID}/tags`);
      expect(tagCalls.map((r) => [r.method, r.body])).toEqual([
        ["POST", { tags: ["web", "cotizar", "utm:google-ads"] }],
        ["DELETE", { tags: [GHL_RETURNING_LEAD_TAG] }],
        ["POST", { tags: [GHL_RETURNING_LEAD_TAG] }],
      ]);
      const paths = ghl.requests.map((r) => `${r.method} ${r.path}`);
      expect(paths.indexOf(`POST /contacts/${FAKE_CONTACT_ID}/notes`)).toBeLessThan(
        paths.indexOf(`DELETE /contacts/${FAKE_CONTACT_ID}/tags`),
      );
    } finally {
      await ghl.close();
    }
  });

  test("a returning lead whose opportunity has no valid createdAt is treated as returning", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.refuseDuplicateOpportunities = true;
    state.existingOpportunities.push({
      id: "OppNoDate00000000001",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: "not-a-date",
    });
    const ghl = await startFakeGhl(state);
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(result).toMatchObject({ opportunity: "reused", opportunityId: "OppNoDate00000000001", returningLead: true });
    } finally {
      await ghl.close();
    }
  });

  test("returning lead: a failed tag removal is reported and the tag is still added", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.refuseDuplicateOpportunities = true;
    state.failures.untag = [400];
    state.existingOpportunities.push({
      id: "OppOldOpen0000000002",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: new Date(Date.now() - 3 * 24 * 3600_000).toISOString(),
    });
    const ghl = await startFakeGhl(state);
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      const failures = await result.followUp();
      expect(failures).toHaveLength(1);
      expect(failures[0]).toMatch(/remove_returning_tag failed: HTTP 400/);
      const last = ghl.requests.at(-1);
      expect([last?.method, last?.body]).toEqual(["POST", { tags: [GHL_RETURNING_LEAD_TAG] }]);
    } finally {
      await ghl.close();
    }
  });

  test("a 'duplicate opportunity' refusal with nothing to reuse still fails (fallback runs)", async () => {
    const state = defaultGhlState();
    state.contactIsNew = false;
    state.refuseDuplicateOpportunities = true;
    state.searchMisses = 99; // the search never shows it
    state.existingOpportunities.push({
      id: "OppNeverIndexed00001",
      contactId: FAKE_CONTACT_ID,
      pipelineId: FAKE_PIPELINE_ID,
      createdAt: new Date().toISOString(),
    });
    const ghl = await startFakeGhl(state);
    try {
      await expect(sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl })).rejects.toThrow(
        /create_opportunity failed: HTTP 400 \(Can not create duplicate opportunity/,
      );
    } finally {
      await ghl.close();
    }
  });

  test("retries ONCE on 5xx and on 429, then succeeds", async () => {
    const ghl = await startFakeGhl({ ...defaultGhlState(), failures: { upsert: [502], create: [429] } });
    try {
      const result = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl });
      expect(result.opportunity).toBe("created");
      expect(ghl.requests.filter((r) => r.path === "/contacts/upsert")).toHaveLength(2);
      expect(ghl.requests.filter((r) => r.path === "/opportunities/")).toHaveLength(2);
    } finally {
      await ghl.close();
    }
  });

  test("two 5xx in a row fail; 4xx is never retried; errors carry no PII nor token", async () => {
    const ghl = await startFakeGhl({ ...defaultGhlState(), failures: { upsert: [500, 503] } });
    try {
      const error = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: ghl.baseUrl }).catch((e: Error) => e);
      expect(String(error)).toContain("upsert_contact failed: HTTP 503 after retry");
      expect(ghl.requests.filter((r) => r.path === "/contacts/upsert")).toHaveLength(2);
    } finally {
      await ghl.close();
    }

    const bad = await startFakeGhl({ ...defaultGhlState(), failures: { upsert: [422] } });
    try {
      const error = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: bad.baseUrl }).catch((e: Error) => e);
      const text = String(error);
      expect(text).toContain("HTTP 422");
      expect(text).toContain("[email]");
      expect(text).not.toContain("prospecto@example.com");
      expect(text).not.toMatch(/81 ?1234 ?5678/);
      expect(text).not.toContain(TOKEN);
      expect(bad.requests.filter((r) => r.path === "/contacts/upsert")).toHaveLength(1);
    } finally {
      await bad.close();
    }
  });

  test("a hung API is cut by the timeout and not retried", async () => {
    const ghl = await startFakeGhl({ ...defaultGhlState(), hangUpsert: true });
    try {
      const started = Date.now();
      const error = await sendLeadToGhlApi(GHL, leadOf(), {
        ...FAST,
        timeoutMs: 300,
        baseUrl: ghl.baseUrl,
      }).catch((e: Error) => e);
      expect(String(error)).toContain("upsert_contact failed: timeout");
      expect(Date.now() - started).toBeLessThan(2000);
      expect(ghl.requests.filter((r) => r.path === "/contacts/upsert")).toHaveLength(1);
    } finally {
      await ghl.close();
    }
  });

  test("redirects are not followed", async () => {
    const target = await startFakeGhl();
    const redirector = await startHttpStub((_req, res) => {
      res.writeHead(307, { Location: `${target.baseUrl}/contacts/upsert` });
      res.end();
    });
    try {
      const error = await sendLeadToGhlApi(GHL, leadOf(), { ...FAST, baseUrl: redirector.baseUrl }).catch(
        (e: Error) => e,
      );
      expect(error).toBeInstanceOf(Error);
      expect(target.requests).toHaveLength(0);
    } finally {
      await redirector.close();
      await target.close();
    }
  });
});

/* -------------------------------------------------------------------------- */

function smtpConfig(port: number): SmtpConfig {
  return {
    host: "127.0.0.1",
    port,
    secure: false,
    requireTls: false,
    auth: null,
    from: "D1SRUPTIVOS <avisos@example.com>",
    to: ["equipo@example.com", "ventas@example.com"],
  };
}

test.describe("delivery chain: API -> webhook -> backup email", () => {
  test("API ok: webhook and email are not used", async () => {
    const ghl = await startFakeGhl();
    const hook = await startHttpStub((_r, res) => sendJson(res, 200, { ok: true }));
    const smtp = await startFakeSmtp();
    try {
      const outcome = await deliverLead(
        { ghlApi: GHL, ghlWebhookUrl: `${hook.baseUrl}/hook`, fallbackEmail: smtpConfig(smtp.port) },
        leadOf(),
        { ghlTransport: { ...FAST, baseUrl: ghl.baseUrl }, emailRender: fakeRender },
      );
      expect(outcome).toMatchObject({ delivered: true, channel: "ghl_api", webhook: "skipped", email: "skipped" });
      expect(hook.requests).toHaveLength(0);
      expect(smtp.mails).toHaveLength(0);
    } finally {
      await Promise.all([ghl.close(), hook.close(), smtp.close()]);
    }
  });

  test("API fails -> webhook takes the lead (flat payload with UTMs and tags)", async () => {
    const ghl = await startFakeGhl({ ...defaultGhlState(), failures: { upsert: [500, 500] } });
    const hook = await startHttpStub((_r, res) => sendJson(res, 200, { ok: true }));
    const smtp = await startFakeSmtp();
    try {
      const lead = leadOf();
      const outcome = await deliverLead(
        { ghlApi: GHL, ghlWebhookUrl: `${hook.baseUrl}/hook`, fallbackEmail: smtpConfig(smtp.port) },
        lead,
        { ghlTransport: { ...FAST, baseUrl: ghl.baseUrl }, emailRender: fakeRender },
      );
      expect(outcome).toMatchObject({ delivered: true, channel: "ghl_webhook", ghlApi: "failed", email: "skipped" });
      expect(hook.requests).toHaveLength(1);
      expect(hook.requests[0].body).toEqual(buildGhlPayload(lead));
      expect(hook.requests[0].body).toMatchObject({
        tags: "web, cotizar, utm:google-ads",
        utm_source: "Google Ads",
        landing_page: `${SITE}/portafolio/sunflower-garden`,
        referrer: "https://www.google.com/search",
        email: PII.email,
      });
      expect(smtp.mails).toHaveLength(0);
    } finally {
      await Promise.all([ghl.close(), hook.close(), smtp.close()]);
    }
  });

  test("API and webhook fail -> backup email over SMTP, with safe headers and no PII in logs", async () => {
    const ghl = await startFakeGhl({ ...defaultGhlState(), failures: { upsert: [500, 500] } });
    const hook = await startHttpStub((_r, res) => sendJson(res, 500, { error: "boom prospecto@example.com" }));
    const smtp = await startFakeSmtp();
    try {
      const lead = leadOf(quoteOf({ name: "Prospecto\r\nBcc: victim@example.com" }));
      const { result: outcome, logs } = await captureLogs(() =>
        deliverLead(
          { ghlApi: GHL, ghlWebhookUrl: `${hook.baseUrl}/hook`, fallbackEmail: smtpConfig(smtp.port) },
          lead,
          { ghlTransport: { ...FAST, baseUrl: ghl.baseUrl }, emailRender: fakeRender },
        ),
      );
      expect(outcome).toMatchObject({ delivered: true, channel: "email", ghlApi: "failed", webhook: "failed" });
      expect(smtp.mails).toHaveLength(1);
      const mail = smtp.mails[0];
      expect(mail.mailFrom).toContain("avisos@example.com");
      expect(mail.rcptTo.join(" ")).toContain("equipo@example.com");
      expect(mail.rcptTo.join(" ")).toContain("ventas@example.com");
      expect(mail.rcptTo.join(" ")).not.toContain("victim@example.com");
      expect(mail.headers).toContain(`Reply-To: ${PII.email}`);
      expect(mail.headers.map((h) => h.toLowerCase())).toContain(`x-d1s-quote-ref: ${lead.quote.idempotencyKey}`);
      expect(mail.headers.some((h) => /^bcc:/i.test(h))).toBe(false);
      // One single-line, encoded Subject; the injected "Bcc:" stayed inside it.
      expect(mail.headers.filter((h) => h.startsWith("Subject:"))).toHaveLength(1);
      expect(mail.data).toContain("Respaldo");

      expect(logs).toContain("[quote] GHL API failed");
      expect(logs).toContain("[quote] GHL webhook failed");
      expect(logs).toContain("lead delivered ONLY by backup email");
      for (const secret of [PII.email, "8112345678", "81 1234 5678", PII.message, TOKEN, hook.baseUrl]) {
        expect(logs, secret).not.toContain(secret);
      }
    } finally {
      await Promise.all([ghl.close(), hook.close(), smtp.close()]);
    }
  });

  test("everything fails -> not delivered (the route answers 502)", async () => {
    const hook = await startHttpStub((_r, res) => sendJson(res, 503, {}));
    const smtp = await startFakeSmtp({ rejectData: true });
    try {
      const { result: outcome, logs } = await captureLogs(() =>
        deliverLead(
          { ghlApi: null, ghlWebhookUrl: `${hook.baseUrl}/hook`, fallbackEmail: smtpConfig(smtp.port) },
          leadOf(),
          { emailRender: fakeRender },
        ),
      );
      expect(outcome).toMatchObject({ delivered: false, channel: null, webhook: "failed", email: "failed" });
      expect(logs).toContain("backup email failed");
      expect(logs).toContain("SMTP 554");
      expect(logs).not.toContain("prospecto@example.com");
    } finally {
      await Promise.all([hook.close(), smtp.close()]);
    }
  });

  test("backup email refuses an unsafe Reply-To and sanitizes the subject", async () => {
    const sent: unknown[] = [];
    const factory = () => ({
      sendMail: async (msg: unknown) => {
        sent.push(msg);
        return { messageId: "<x@test>" };
      },
      close: () => {},
    });
    const lead = leadOf();
    const unsafe: QuoteLead = { ...lead, quote: { ...lead.quote, email: "a@example.com, b@example.com" } };
    const options = { transportFactory: factory, render: fakeRender };
    await expect(sendFallbackEmail(smtpConfig(25), unsafe, "ghl_failed", options)).rejects.toThrow("unsafe reply-to");
    expect(sent).toHaveLength(0);

    const LS = String.fromCharCode(0x2028);
    expect(safeHeaderValue(`Hola\r\nBcc: x@y.z${LS}fin`)).toBe("Hola Bcc: x@y.z fin");
    expect(safeHeaderValue("a".repeat(300))).toHaveLength(150);

    await sendFallbackEmail(smtpConfig(25), lead, "ghl_not_configured", options);
    expect(sent[0]).toMatchObject({
      from: "D1SRUPTIVOS <avisos@example.com>",
      to: ["equipo@example.com", "ventas@example.com"],
      replyTo: PII.email,
      subject: "[Respaldo] Nueva cotización: Empresa GHL (Prospecto Pérez García)",
    });
    expect((sent[0] as { text: string }).text).toContain("NO está en el CRM");
  });
});

/* -------------------------------------------------------------------------- */

const ENV_KEYS = [
  "APP_ENV",
  "NEXT_PUBLIC_APP_ENV",
  "VERCEL_ENV",
  "GHL_PRIVATE_TOKEN",
  "GHL_LOCATION_ID",
  "GHL_PIPELINE_ID",
  "GHL_PIPELINE_STAGE_ID",
  "GHL_WEBHOOK_URL",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_SECURE",
  "SMTP_USER",
  "SMTP_PASS",
  "QUOTE_FALLBACK_FROM",
  "QUOTE_TO_EMAIL",
  "TURNSTILE_SECRET_KEY",
  "META_CAPI_ACCESS_TOKEN",
] as const;

test.describe("POST /api/quote handler (injected transports)", () => {
  let saved: Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = {};
  test.beforeEach(() => {
    saved = {};
    for (const key of ENV_KEYS) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });
  test.afterEach(() => {
    for (const key of ENV_KEYS) {
      const value = saved[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  function request(body: Record<string, unknown>): NextRequest {
    return new NextRequest("http://localhost/api/quote", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-forwarded-for": `10.${randomInt(0, 255)}.${randomInt(0, 255)}.${randomInt(1, 254)}`,
      },
      body: JSON.stringify(body),
    });
  }

  function useGhlEnv(): void {
    process.env.GHL_PRIVATE_TOKEN = TOKEN;
    process.env.GHL_LOCATION_ID = FAKE_LOCATION_ID;
    process.env.GHL_PIPELINE_ID = FAKE_PIPELINE_ID;
    process.env.GHL_PIPELINE_STAGE_ID = FAKE_STAGE_ID;
  }

  const passTurnstile = async () => ({ ok: true }) as const;

  test("deployed (production / staging) without any channel answers 503 and sends nothing", async () => {
    for (const appEnv of ["production", "staging"]) {
      process.env.APP_ENV = appEnv;
      process.env.TURNSTILE_SECRET_KEY = "real-looking-secret-for-unit-test";
      let verified = false;
      const { result: res, logs } = await captureLogs(() =>
        handleQuote(request(payload()), {
          schedule: () => {},
          verifyTurnstile: async () => {
            verified = true;
            return { ok: true };
          },
        }),
      );
      expect(res.status, appEnv).toBe(503);
      expect((await res.json()).error).toBe("service_unavailable");
      expect(verified).toBe(false);
      expect(logs).toContain("MISCONFIGURED");
      expect(logs).toContain("no delivery channel");
    }
  });

  test("deployed with a channel but the Turnstile TEST secret answers 503", async () => {
    process.env.APP_ENV = "production";
    useGhlEnv();
    process.env.TURNSTILE_SECRET_KEY = "1x0000000000000000000000000000000AA";
    const { result: res } = await captureLogs(() => handleQuote(request(payload()), { schedule: () => {} }));
    expect(res.status).toBe(503);
  });

  test("double submission with the same key creates ONE opportunity; follow-up runs after the response", async () => {
    useGhlEnv();
    const ghl = await startFakeGhl();
    try {
      const tasks: (() => Promise<unknown>)[] = [];
      const deps = {
        schedule: (task: Promise<unknown> | (() => Promise<unknown>)) => {
          if (typeof task === "function") tasks.push(task);
        },
        verifyTurnstile: passTurnstile,
        ghlTransport: { ...FAST, baseUrl: ghl.baseUrl },
      };
      const body = payload();
      const { result: first, logs } = await captureLogs(() => handleQuote(request(body), deps));
      expect(first.status).toBe(200);
      expect(await first.json()).toEqual({ ok: true });

      // Tags / note are NOT on the response path.
      expect(ghl.requests.some((r) => r.path.endsWith("/tags"))).toBe(false);
      await Promise.all(tasks.map((t) => t()));
      expect(ghl.requests.some((r) => r.path.endsWith("/tags"))).toBe(true);
      expect(ghl.requests.some((r) => r.path.endsWith("/notes"))).toBe(true);

      const { result: second } = await captureLogs(() => handleQuote(request(body), deps));
      expect(await second.json()).toEqual({ ok: true, duplicate: true });
      expect(ghl.requests.filter((r) => r.path === "/opportunities/")).toHaveLength(1);
      expect(ghl.requests.filter((r) => r.path === "/contacts/upsert")).toHaveLength(1);

      for (const secret of [PII.email, "8112345678", PII.message, TOKEN]) {
        expect(logs, secret).not.toContain(secret);
      }
    } finally {
      await ghl.close();
    }
  });

  test("every channel failing answers 502 and releases the key so a retry can succeed", async () => {
    useGhlEnv();
    const ghl = await startFakeGhl({ ...defaultGhlState(), failures: { upsert: [500, 500] } });
    try {
      const deps = { schedule: () => {}, verifyTurnstile: passTurnstile, ghlTransport: { ...FAST, baseUrl: ghl.baseUrl } };
      const body = payload();
      const { result: failed, logs } = await captureLogs(() => handleQuote(request(body), deps));
      expect(failed.status).toBe(502);
      const json = await failed.json();
      expect(json.error).toBe("delivery_failed");
      expect(JSON.stringify(json)).not.toMatch(/GHL|upsert|HTTP|500/);
      expect(logs).toContain("delivery failed: lead NOT captured (502)");
      expect(logs).not.toContain(PII.email);

      const { result: retry } = await captureLogs(() => handleQuote(request(body), deps));
      expect(retry.status).toBe(200);
      expect(ghl.requests.filter((r) => r.path === "/opportunities/")).toHaveLength(1);
    } finally {
      await ghl.close();
    }
  });

  test("local dev without channels answers a simulated success", async () => {
    const { result: res } = await captureLogs(() =>
      handleQuote(request(payload()), { schedule: () => {}, verifyTurnstile: passTurnstile }),
    );
    expect(await res.json()).toEqual({ ok: true, simulated: true });
  });
});
