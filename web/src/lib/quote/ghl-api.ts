/**
 * GoHighLevel (LeadConnector) API v2 client for /cotizar. SERVER ONLY.
 *
 * Auth: Private Integration token of the sub-account (`GHL_PRIVATE_TOKEN`),
 * sent as `Authorization: Bearer <token>` with `Version: 2021-07-28`.
 * Official reference: https://marketplace.gohighlevel.com/docs/ (OpenAPI in
 * github.com/GoHighLevel/highlevel-api-docs, apps/contacts.json,
 * apps/opportunities.json, apps/locations.json).
 *
 * Flow for one lead (critical path, bounded by GHL_DEADLINE_MS):
 *  1. Custom field ids by `fieldKey` (GET /locations/{id}/customFields,
 *     cached per instance). Failure is NOT fatal: the lead goes without them
 *     and the follow-up note still carries every value.
 *  2. Upsert contact (POST /contacts/upsert). GHL de-duplicates by email /
 *     phone following the sub-account "Allow Duplicate Contact" setting.
 *     `tags` are NOT sent here: on upsert they REPLACE the contact's tags.
 *  3. Only for an existing contact: look for an OPEN opportunity of that
 *     contact in the pipeline created in the last 24 h (double submissions,
 *     even across instances) and reuse it.
 *  4. Create the opportunity (POST /opportunities/) in the entry stage.
 *     If GHL refuses it as a duplicate (sub-account without "Allow duplicate
 *     opportunities"), reuse the contact's open one. When that one is older
 *     than 24 h it is a RETURNING lead: the workflow trigger (opportunity
 *     created / stage changed) will not fire, so step 7 alerts the team.
 * Follow-up (run in `after()`, best effort, never fails the lead):
 *  5. Add tags (POST /contacts/{id}/tags: merges, does not replace).
 *  6. Add a note with the full request (POST /contacts/{id}/notes).
 *  7. Returning lead only, after 5 and 6: remove and re-add the tag
 *     `cotizar-recurrente` (DELETE then POST /contacts/{id}/tags) so the GHL
 *     workflow "Lead web recurrente" (trigger: Contact Tag Added) fires on
 *     every new request, even if the tag was left on the contact.
 *
 * Every request: short timeout, `redirect: "error"`, `cache: "no-store"`,
 * response bodies capped (GHL_MAX_RESPONSE_BYTES), ONE retry only on
 * 429 / 5xx with a short backoff. Errors carry the step and
 * the HTTP status (plus a scrubbed, clamped provider message for 4xx); never
 * the token, never the request body.
 *
 * Rate limits (official): 100 requests / 10 s and 200,000 / day per
 * sub-account. One lead uses 3 to 6 requests.
 */
import { scrubText } from "@/lib/monitoring/sentry";
import type { QuoteAttribution, QuoteRequest } from "@/lib/quote-schema";
import { ResponseBodyError, readJsonWithLimit } from "./http";
import { normalizePhoneForMeta } from "./meta-capi";

/** Fixed host. Not configurable by env (tests inject a base URL by parameter). */
export const GHL_API_BASE_URL = "https://services.leadconnectorhq.com";
/** The only `Version` accepted by the v2 endpoints used here. */
export const GHL_API_VERSION = "2021-07-28";
export const GHL_REQUEST_TIMEOUT_MS = 4000;
/** Budget for the whole critical path (custom fields + upsert + search + create). */
export const GHL_DEADLINE_MS = 8000;
export const GHL_RETRY_BACKOFF_MS = 400;
/**
 * Largest response body read from GHL. The custom field list is the biggest
 * one (tens of KB for a typical sub-account); anything beyond this is
 * treated as a failure instead of being buffered in memory.
 */
export const GHL_MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
/** Error bodies only feed a 120-character log detail. */
const GHL_MAX_ERROR_BYTES = 16 * 1024;
const MAX_RETRY_AFTER_MS = 1500;
const CUSTOM_FIELDS_TTL_MS = 10 * 60 * 1000;
const CUSTOM_FIELDS_FAILURE_TTL_MS = 60 * 1000;
const REUSE_OPPORTUNITY_WINDOW_MS = 24 * 60 * 60 * 1000;
/** Searches after a "duplicate opportunity" refusal (GHL indexes new ones with a delay). */
const DUPLICATE_SEARCH_ATTEMPTS = 3;
/**
 * Added to a returning lead (open opportunity > 24 h reused after a
 * "duplicate opportunity" refusal). Triggers the "Lead web recurrente"
 * workflow in GHL (docs/cotizar-backend.md, section 3.6).
 */
export const GHL_RETURNING_LEAD_TAG = "cotizar-recurrente";

/**
 * Contact custom fields, by GHL `fieldKey` (Settings -> Custom Fields ->
 * "Unique Key", shown as {{ contact.<key> }}). Created by hand in GHL
 * (docs/cotizar-backend.md). Any key that does not exist is skipped.
 */
export const GHL_CUSTOM_FIELD_KEYS = {
  services: "contact.servicio_de_interes",
  budget: "contact.presupuesto",
  message: "contact.mensaje",
  utmSource: "contact.utm_source",
  utmMedium: "contact.utm_medium",
  utmCampaign: "contact.utm_campaign",
  utmTerm: "contact.utm_term",
  utmContent: "contact.utm_content",
  gclid: "contact.gclid",
  fbclid: "contact.fbclid",
  landingPage: "contact.landing_page",
  referrer: "contact.referrer",
} as const;

export type GhlFieldName = keyof typeof GHL_CUSTOM_FIELD_KEYS;

export interface GhlApiConfig {
  token: string;
  locationId: string;
  pipelineId: string;
  pipelineStageId: string;
}

/** Test-only overrides, passed by parameter (never read from env). */
export interface GhlTransportOptions {
  baseUrl?: string;
  timeoutMs?: number;
  deadlineMs?: number;
  backoffMs?: number;
}

export interface QuoteLead {
  quote: QuoteRequest;
  submittedAt: Date;
  /** Canonical site URL (no trailing slash), to build absolute landing URLs. */
  siteUrl: string;
  /** URL of the form page. */
  pageUrl: string;
}

export type GhlStep =
  | "custom_fields"
  | "upsert_contact"
  | "search_opportunity"
  | "create_opportunity"
  | "add_tags"
  | "add_note"
  | "remove_returning_tag"
  | "add_returning_tag";

export class GhlApiError extends Error {
  constructor(
    readonly step: GhlStep,
    readonly reason: string,
    readonly detail?: string,
    /** HTTP status of the final GHL answer, when there was one. */
    readonly status?: number,
  ) {
    super(`GHL ${step} failed: ${reason}${detail ? ` (${detail})` : ""}`);
    this.name = "GhlApiError";
  }
}

/**
 * GHL refuses a second open opportunity of the same contact in a pipeline
 * when the sub-account does not allow duplicate opportunities:
 * HTTP 400 "Can not create duplicate opportunity for the contact."
 */
export function isDuplicateOpportunityError(error: unknown): boolean {
  return (
    error instanceof GhlApiError &&
    error.step === "create_opportunity" &&
    error.status === 400 &&
    /duplicate opportunity/i.test(error.detail ?? "")
  );
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,64}$/;

/* --------------------------------------------------------------------------
 * Pure builders (exported for tests)
 * ------------------------------------------------------------------------ */

export interface GhlCustomFieldDef {
  id: string;
  dataType: string;
}

export interface GhlCustomFieldValue {
  id: string;
  field_value: string | string[];
}

const ARRAY_TYPES = new Set(["MULTIPLE_OPTIONS", "CHECKBOX"]);

export function splitName(name: string): { firstName: string; lastName: string } {
  const [first = name, ...rest] = name.trim().split(/\s+/);
  return { firstName: first, lastName: rest.join(" ") };
}

/** E.164 when the number can be normalized (10-digit MX numbers get +52), else as typed. */
export function phoneForGhl(phone: string): string {
  const digits = normalizePhoneForMeta(phone);
  return digits ? `+${digits}` : phone;
}

/** Tag-safe slug: lowercase ASCII, digits, dot, dash, underscore; max 40. */
export function tagSlug(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 40);
}

export function buildGhlTags(quote: QuoteRequest): string[] {
  const tags = ["web", "cotizar"];
  const source = quote.attribution?.utmSource ? tagSlug(quote.attribution.utmSource) : "";
  if (source) tags.push(`utm:${source}`);
  return tags;
}

/** Values per custom field name (only non-empty ones). */
export function leadFieldValues(lead: QuoteLead): Partial<Record<GhlFieldName, string | string[]>> {
  const { quote } = lead;
  const a: QuoteAttribution = quote.attribution ?? {};
  const values: Partial<Record<GhlFieldName, string | string[]>> = {
    services: quote.services,
    message: quote.message,
  };
  if (quote.budget) values.budget = quote.budget;
  if (a.utmSource) values.utmSource = a.utmSource;
  if (a.utmMedium) values.utmMedium = a.utmMedium;
  if (a.utmCampaign) values.utmCampaign = a.utmCampaign;
  if (a.utmTerm) values.utmTerm = a.utmTerm;
  if (a.utmContent) values.utmContent = a.utmContent;
  if (a.gclid) values.gclid = a.gclid;
  if (a.fbclid) values.fbclid = a.fbclid;
  if (a.landingPage) values.landingPage = `${lead.siteUrl}${a.landingPage}`;
  if (a.referrer) values.referrer = a.referrer;
  return values;
}

/** Maps values to `{ id, field_value }`; returns the field keys that do not exist in GHL. */
export function buildCustomFields(
  lead: QuoteLead,
  defs: ReadonlyMap<string, GhlCustomFieldDef>,
): { customFields: GhlCustomFieldValue[]; unmapped: string[] } {
  const customFields: GhlCustomFieldValue[] = [];
  const unmapped: string[] = [];
  for (const [name, value] of Object.entries(leadFieldValues(lead)) as [GhlFieldName, string | string[]][]) {
    const key = GHL_CUSTOM_FIELD_KEYS[name];
    const def = defs.get(key);
    if (!def) {
      unmapped.push(key);
      continue;
    }
    const asArray = Array.isArray(value) ? value : [value];
    customFields.push({
      id: def.id,
      field_value: ARRAY_TYPES.has(def.dataType) ? asArray : asArray.join(", "),
    });
  }
  return { customFields, unmapped };
}

export interface GhlUpsertContactBody {
  locationId: string;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  phone: string;
  companyName: string;
  source: string;
  customFields: GhlCustomFieldValue[];
}

export const GHL_CONTACT_SOURCE = "Sitio web · /cotizar";

export function buildUpsertContactBody(
  config: GhlApiConfig,
  lead: QuoteLead,
  customFields: GhlCustomFieldValue[],
): GhlUpsertContactBody {
  const { quote } = lead;
  return {
    locationId: config.locationId,
    ...splitName(quote.name),
    name: quote.name,
    email: quote.email,
    phone: phoneForGhl(quote.phone),
    companyName: quote.company,
    source: GHL_CONTACT_SOURCE,
    customFields,
  };
}

export interface GhlCreateOpportunityBody {
  pipelineId: string;
  locationId: string;
  name: string;
  pipelineStageId: string;
  status: "open";
  contactId: string;
}

/**
 * No `monetaryValue`: the budget is a range chosen by the prospect, not a
 * deal value. It is stored as text in the `presupuesto` custom field.
 */
export function buildCreateOpportunityBody(
  config: GhlApiConfig,
  quote: QuoteRequest,
  contactId: string,
): GhlCreateOpportunityBody {
  const name = `Web · ${quote.company}`;
  return {
    pipelineId: config.pipelineId,
    locationId: config.locationId,
    name: name.length > 120 ? `${name.slice(0, 119)}…` : name,
    pipelineStageId: config.pipelineStageId,
    status: "open",
    contactId,
  };
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Mexico_City",
  }).format(date);
}

/** Plain-text note with the full request (history survives later upserts). */
export function buildLeadNote(lead: QuoteLead): string {
  const { quote } = lead;
  const a: QuoteAttribution = quote.attribution ?? {};
  const origin = [
    a.utmSource && `utm_source: ${a.utmSource}`,
    a.utmMedium && `utm_medium: ${a.utmMedium}`,
    a.utmCampaign && `utm_campaign: ${a.utmCampaign}`,
    a.utmTerm && `utm_term: ${a.utmTerm}`,
    a.utmContent && `utm_content: ${a.utmContent}`,
    a.gclid && `gclid: ${a.gclid}`,
    a.fbclid && `fbclid: ${a.fbclid}`,
    a.landingPage && `Landing: ${lead.siteUrl}${a.landingPage}`,
    a.referrer && `Referrer: ${a.referrer}`,
  ].filter(Boolean);
  return [
    "Solicitud de cotización desde el sitio web",
    `Fecha: ${formatDate(lead.submittedAt)}`,
    `Referencia: ${quote.idempotencyKey}`,
    `Página: ${lead.pageUrl}`,
    `Empresa / marca: ${quote.company}`,
    `Servicios: ${quote.services.join(", ")}`,
    `Presupuesto: ${quote.budget || "No indicado"}`,
    "",
    "Proyecto:",
    quote.message,
    "",
    `Origen: ${origin.length > 0 ? origin.join(" · ") : "directo / sin UTM"}`,
  ].join("\n");
}

/* --------------------------------------------------------------------------
 * HTTP
 * ------------------------------------------------------------------------ */

interface ResolvedTransport {
  baseUrl: string;
  timeoutMs: number;
  backoffMs: number;
}

function resolveTransport(t: GhlTransportOptions | undefined): ResolvedTransport {
  return {
    baseUrl: t?.baseUrl ?? GHL_API_BASE_URL,
    timeoutMs: t?.timeoutMs ?? GHL_REQUEST_TIMEOUT_MS,
    backoffMs: t?.backoffMs ?? GHL_RETRY_BACKOFF_MS,
  };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Provider message for 4xx, scrubbed of emails / phones and clamped. */
async function safeDetail(res: Response): Promise<string | undefined> {
  if (res.status >= 500) {
    await res.body?.cancel().catch(() => {});
    return undefined;
  }
  try {
    const data: unknown = await readJsonWithLimit(res, GHL_MAX_ERROR_BYTES);
    if (!data || typeof data !== "object" || !("message" in data)) return undefined;
    const raw = (data as { message: unknown }).message;
    const text = Array.isArray(raw) ? raw.filter((m) => typeof m === "string").join("; ") : raw;
    return typeof text === "string" ? scrubText(text).replace(/\s+/g, " ").slice(0, 120) : undefined;
  } catch {
    return undefined;
  }
}

interface RequestSpec {
  step: GhlStep;
  method: "GET" | "POST" | "DELETE";
  path: string;
  query?: Record<string, string>;
  body?: unknown;
  /** Absolute epoch ms after which no request is started. */
  deadline: number;
}

async function ghlRequest(config: GhlApiConfig, t: ResolvedTransport, spec: RequestSpec): Promise<unknown> {
  const url = new URL(spec.path, t.baseUrl);
  for (const [k, v] of Object.entries(spec.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = {
    Authorization: `Bearer ${config.token}`,
    Version: GHL_API_VERSION,
    Accept: "application/json",
  };
  if (spec.body !== undefined) headers["Content-Type"] = "application/json";

  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = spec.deadline - Date.now();
    if (remaining < 100) throw new GhlApiError(spec.step, "deadline exceeded");
    let res: Response;
    try {
      res = await fetch(url, {
        method: spec.method,
        headers,
        body: spec.body === undefined ? undefined : JSON.stringify(spec.body),
        signal: AbortSignal.timeout(Math.min(t.timeoutMs, remaining)),
        cache: "no-store",
        redirect: "error",
      });
    } catch (error) {
      // No retry: the request may have reached GHL (avoid duplicate writes).
      const name = error instanceof Error ? error.name : "";
      throw new GhlApiError(spec.step, name === "TimeoutError" || name === "AbortError" ? "timeout" : "network error");
    }
    if (res.ok) {
      try {
        return await readJsonWithLimit(res, GHL_MAX_RESPONSE_BYTES);
      } catch (error) {
        // Not retried: the write may already have happened.
        if (error instanceof ResponseBodyError) throw new GhlApiError(spec.step, `${error.reason} (${res.status})`);
        const name = error instanceof Error ? error.name : "";
        throw new GhlApiError(
          spec.step,
          name === "TimeoutError" || name === "AbortError" ? "timeout reading response" : `unreadable response (${res.status})`,
        );
      }
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt === 0) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait =
        res.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0
          ? Math.min(retryAfter * 1000, MAX_RETRY_AFTER_MS)
          : t.backoffMs;
      await res.body?.cancel().catch(() => {});
      if (spec.deadline - Date.now() - wait < 100) throw new GhlApiError(spec.step, `HTTP ${res.status}, no time to retry`);
      await sleep(wait);
      continue;
    }
    throw new GhlApiError(
      spec.step,
      `HTTP ${res.status}${attempt > 0 ? " after retry" : ""}`,
      await safeDetail(res),
      res.status,
    );
  }
  // Unreachable: the loop either returns or throws.
  throw new GhlApiError(spec.step, "exhausted");
}

/* --------------------------------------------------------------------------
 * Custom field ids (cached per instance)
 * ------------------------------------------------------------------------ */

const fieldCache = new Map<string, { expiresAt: number; defs: Map<string, GhlCustomFieldDef> }>();

/** Test helper: forget cached custom field ids. */
export function resetGhlCustomFieldCache(): void {
  fieldCache.clear();
}

async function getCustomFieldDefs(
  config: GhlApiConfig,
  t: ResolvedTransport,
  deadline: number,
): Promise<{ defs: Map<string, GhlCustomFieldDef>; error: GhlApiError | null }> {
  const cacheKey = `${t.baseUrl}|${config.locationId}`;
  const cached = fieldCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return { defs: cached.defs, error: null };
  try {
    const data = await ghlRequest(config, t, {
      step: "custom_fields",
      method: "GET",
      path: `/locations/${encodeURIComponent(config.locationId)}/customFields`,
      query: { model: "contact" },
      deadline: Math.min(deadline, Date.now() + t.timeoutMs),
    });
    const defs = new Map<string, GhlCustomFieldDef>();
    const list = data && typeof data === "object" && "customFields" in data ? (data as { customFields: unknown }).customFields : [];
    if (Array.isArray(list)) {
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const { id, fieldKey, dataType } = item as { id?: unknown; fieldKey?: unknown; dataType?: unknown };
        if (typeof id === "string" && SAFE_ID.test(id) && typeof fieldKey === "string") {
          defs.set(fieldKey, { id, dataType: typeof dataType === "string" ? dataType : "TEXT" });
        }
      }
    }
    fieldCache.set(cacheKey, { expiresAt: Date.now() + CUSTOM_FIELDS_TTL_MS, defs });
    return { defs, error: null };
  } catch (error) {
    const defs = new Map<string, GhlCustomFieldDef>();
    // Short negative cache: do not spend the deadline on every lead while GHL is degraded.
    fieldCache.set(cacheKey, { expiresAt: Date.now() + CUSTOM_FIELDS_FAILURE_TTL_MS, defs });
    return { defs, error: error instanceof GhlApiError ? error : new GhlApiError("custom_fields", "unexpected error") };
  }
}

/* --------------------------------------------------------------------------
 * Lead delivery
 * ------------------------------------------------------------------------ */

function readId(data: unknown, container: "contact" | "opportunity", step: GhlStep): string {
  const inner = data && typeof data === "object" ? (data as Record<string, unknown>)[container] : null;
  const id = inner && typeof inner === "object" ? (inner as { id?: unknown }).id : null;
  if (typeof id !== "string" || !SAFE_ID.test(id)) throw new GhlApiError(step, `response without a valid ${container} id`);
  return id;
}

interface FoundOpportunity {
  id: string;
  /** `createdAt` in epoch ms; null when GHL did not send a valid one. */
  createdMs: number | null;
}

async function findRecentOpenOpportunity(
  config: GhlApiConfig,
  t: ResolvedTransport,
  contactId: string,
  now: number,
  deadline: number,
  maxAgeMs: number = REUSE_OPPORTUNITY_WINDOW_MS,
): Promise<FoundOpportunity | null> {
  const data = await ghlRequest(config, t, {
    step: "search_opportunity",
    method: "GET",
    path: "/opportunities/search",
    query: {
      location_id: config.locationId,
      pipeline_id: config.pipelineId,
      contact_id: contactId,
      status: "open",
      limit: "20",
    },
    deadline,
  });
  const list = data && typeof data === "object" ? (data as { opportunities?: unknown }).opportunities : null;
  if (!Array.isArray(list)) return null;
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const { id, contactId: owner, pipelineId, createdAt } = item as Record<string, unknown>;
    if (typeof id !== "string" || !SAFE_ID.test(id)) continue;
    if (owner !== undefined && owner !== contactId) continue;
    if (pipelineId !== undefined && pipelineId !== config.pipelineId) continue;
    const created = typeof createdAt === "string" ? Date.parse(createdAt) : NaN;
    const createdMs = Number.isFinite(created) ? created : null;
    if (maxAgeMs === Infinity || (createdMs !== null && now - createdMs < maxAgeMs)) return { id, createdMs };
  }
  return null;
}

/**
 * After a "duplicate opportunity" refusal: any open opportunity of the contact
 * in the pipeline (no age limit). Retries while the search index catches up.
 */
async function findOpenOpportunityAfterDuplicate(
  config: GhlApiConfig,
  t: ResolvedTransport,
  contactId: string,
  deadline: number,
): Promise<FoundOpportunity | null> {
  for (let attempt = 0; attempt < DUPLICATE_SEARCH_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      const wait = t.backoffMs * 2;
      // Same guard as ghlRequest: never sleep past the deadline.
      if (deadline - Date.now() - wait < 100) return null;
      await sleep(wait);
    }
    try {
      const found = await findRecentOpenOpportunity(config, t, contactId, Date.now(), deadline, Infinity);
      if (found) return found;
    } catch {
      return null;
    }
  }
  return null;
}

export interface GhlDeliveryResult {
  contactId: string;
  opportunityId: string;
  contactCreated: boolean;
  opportunity: "created" | "reused";
  /**
   * The contact came back with a NEW request and GHL refused a second
   * opportunity: the open one (> 24 h old, or of unknown age) was reused, so
   * no "opportunity created" workflow runs. The follow-up adds
   * GHL_RETURNING_LEAD_TAG to alert the team.
   */
  returningLead: boolean;
  /** Custom field keys that do not exist in the sub-account (configuration gap). */
  unmappedFields: string[];
  /** Non-fatal problems on the critical path (custom fields, search). */
  warnings: string[];
  /** Tags + note (+ returning-lead tag). Run after the response; resolves to the list of failures. */
  followUp: () => Promise<string[]>;
}

/**
 * Creates or updates the contact and creates (or reuses) the opportunity.
 * Throws `GhlApiError` if the contact or the opportunity could not be
 * written: the caller then falls back to the webhook / backup email.
 */
export async function sendLeadToGhlApi(
  config: GhlApiConfig,
  lead: QuoteLead,
  transport?: GhlTransportOptions,
): Promise<GhlDeliveryResult> {
  const t = resolveTransport(transport);
  const started = Date.now();
  const deadline = started + (transport?.deadlineMs ?? GHL_DEADLINE_MS);
  const warnings: string[] = [];

  const fields = await getCustomFieldDefs(config, t, deadline);
  if (fields.error) warnings.push(fields.error.message);
  const { customFields, unmapped } = buildCustomFields(lead, fields.defs);

  const upserted = await ghlRequest(config, t, {
    step: "upsert_contact",
    method: "POST",
    path: "/contacts/upsert",
    body: buildUpsertContactBody(config, lead, customFields),
    deadline,
  });
  const contactId = readId(upserted, "contact", "upsert_contact");
  const contactCreated = !!(upserted && typeof upserted === "object" && (upserted as { new?: unknown }).new === true);

  let reusedId: string | null = null;
  let returningLead = false;
  if (!contactCreated) {
    try {
      reusedId = (await findRecentOpenOpportunity(config, t, contactId, started, deadline))?.id ?? null;
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : "GHL search_opportunity failed");
    }
  }

  let opportunityId: string;
  if (reusedId) {
    opportunityId = reusedId;
  } else {
    try {
      const created = await ghlRequest(config, t, {
        step: "create_opportunity",
        method: "POST",
        path: "/opportunities/",
        body: buildCreateOpportunityBody(config, lead.quote, contactId),
        deadline,
      });
      opportunityId = readId(created, "opportunity", "create_opportunity");
    } catch (error) {
      if (!isDuplicateOpportunityError(error)) throw error;
      // The contact already has an open opportunity in this pipeline that the
      // search above missed: GHL's search index lags a few seconds behind a
      // create, and an older one (> 24 h) is skipped on purpose. Reuse it.
      const found = await findOpenOpportunityAfterDuplicate(config, t, contactId, deadline);
      if (!found) throw error;
      reusedId = found.id;
      // Within 24 h it is the same request (double submission, index lag):
      // the first create already started the workflow. Older, or of unknown
      // age, it is a returning lead that must reach the team.
      returningLead = found.createdMs === null || started - found.createdMs >= REUSE_OPPORTUNITY_WINDOW_MS;
      warnings.push(
        returningLead
          ? `GHL refused a duplicate opportunity: reused the contact's open one (> 24 h, returning lead: tag ${GHL_RETURNING_LEAD_TAG})`
          : "GHL refused a duplicate opportunity: reused the contact's open one",
      );
      opportunityId = reusedId;
    }
  }

  const followUp = async (): Promise<string[]> => {
    const followDeadline = Date.now() + t.timeoutMs * 2;
    const contactPath = `/contacts/${encodeURIComponent(contactId)}`;
    const results = await Promise.allSettled([
      ghlRequest(config, t, {
        step: "add_tags",
        method: "POST",
        path: `${contactPath}/tags`,
        body: { tags: buildGhlTags(lead.quote) },
        deadline: followDeadline,
      }),
      ghlRequest(config, t, {
        step: "add_note",
        method: "POST",
        path: `${contactPath}/notes`,
        body: { body: buildLeadNote(lead) },
        deadline: followDeadline,
      }),
    ]);
    const failures = results.flatMap((r) =>
      r.status === "rejected" ? [r.reason instanceof Error ? r.reason.message : "GHL follow-up failed"] : [],
    );
    if (returningLead) {
      // After the note, so the workflow's alert finds it. Remove first: "Contact
      // Tag Added" only fires if the tag was not already on the contact. A
      // failed removal is reported, but the add is still attempted.
      const returningTag = { tags: [GHL_RETURNING_LEAD_TAG] };
      for (const [step, method] of [
        ["remove_returning_tag", "DELETE"],
        ["add_returning_tag", "POST"],
      ] as const) {
        try {
          await ghlRequest(config, t, {
            step,
            method,
            path: `${contactPath}/tags`,
            body: returningTag,
            deadline: Date.now() + t.timeoutMs,
          });
        } catch (error) {
          failures.push(error instanceof Error ? error.message : `GHL ${step} failed`);
        }
      }
    }
    return failures;
  };

  return {
    contactId,
    opportunityId,
    contactCreated,
    opportunity: reusedId ? "reused" : "created",
    returningLead,
    unmappedFields: unmapped,
    warnings,
    followUp,
  };
}
