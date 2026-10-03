/**
 * Single source of truth for the /cotizar form validation.
 *
 * Imported by BOTH the client (`QuoteForm.tsx`, instant feedback) and the
 * server (`app/api/quote/route.ts`, the real gate). Never import server-only
 * modules here: this file ships to the browser.
 *
 * Normalization (applied before every check):
 *  - single-line fields: control characters (incl. CR/LF, which could inject
 *    email headers) become spaces, whitespace runs collapse, value is trimmed;
 *  - multi-line fields (message): CRLF -> LF, other control chars removed,
 *    at most 2 consecutive blank lines, trimmed.
 */
import { z } from "zod";
import { budgetRanges, serviceOptions } from "@/lib/data";

// No `new Function` JIT: the CSP has no 'unsafe-eval', and Zod's eval probe
// would log a CSP violation in the browser (docs/seguridad-headers.md).
z.config({ jitless: true });

/** Max lengths (characters, after normalization). */
export const QUOTE_LIMITS = {
  name: 100,
  company: 120,
  email: 254,
  phone: 30,
  message: 3000,
} as const;

/** Hard cap for the raw JSON body accepted by POST /api/quote (bytes). */
export const QUOTE_MAX_BODY_BYTES = 16 * 1024;

/** Submissions faster than this (since the form mounted) are rejected. */
export const QUOTE_MIN_FILL_MS = 3000;

/** Name of the honeypot field (looks like a plausible field to bots). */
export const QUOTE_HONEYPOT_FIELD = "website";

/** Turnstile widget `action`, checked again by the server. */
export const QUOTE_TURNSTILE_ACTION = "quote";

// Control chars: C0 range, DEL, C1 range, plus Unicode line/paragraph separators.
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
// Same, but keeps "\n" (U+000A) for multi-line text.
const CONTROL_CHARS_EXCEPT_LF = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u2028\u2029]/g;

export function normalizeSingleLine(value: string): string {
  return value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
}

export function normalizeMultiLine(value: string): string {
  return value
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL_CHARS_EXCEPT_LF, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function singleLine(schema: z.ZodString) {
  return z.preprocess((v) => (typeof v === "string" ? normalizeSingleLine(v) : v), schema);
}

function maxMessage(max: number): string {
  return `Máximo ${max} caracteres.`;
}

/** Phone / WhatsApp: digits with optional +, spaces, dashes, dots, parentheses. */
const PHONE_PATTERN = /^\+?[\d\s().-]+$/;

function countDigits(value: string): number {
  return value.replace(/\D/g, "").length;
}

const requiredText = (requiredError: string, max: number) =>
  singleLine(
    z
      .string({ error: requiredError })
      .min(1, { error: requiredError, abort: true })
      .max(max, { error: maxMessage(max) }),
  );

/** Fields the visitor fills in. Used by the client and the server. */
export const quoteFieldsSchema = z.object({
  name: requiredText("Cuéntanos tu nombre completo.", QUOTE_LIMITS.name),
  company: requiredText("¿Cómo se llama tu empresa o marca?", QUOTE_LIMITS.company),
  email: singleLine(
    z
      .string({ error: "Necesitamos un email para contactarte." })
      .min(1, { error: "Necesitamos un email para contactarte.", abort: true })
      .max(QUOTE_LIMITS.email, { error: maxMessage(QUOTE_LIMITS.email), abort: true })
      .regex(z.regexes.email, { error: "Ese email no parece válido." }),
  ),
  phone: singleLine(
    z
      .string({ error: "Déjanos un teléfono o WhatsApp." })
      .min(1, { error: "Déjanos un teléfono o WhatsApp.", abort: true })
      .max(QUOTE_LIMITS.phone, { error: maxMessage(QUOTE_LIMITS.phone), abort: true })
      .regex(PHONE_PATTERN, { error: "Ese teléfono no parece válido.", abort: true })
      .refine((v) => countDigits(v) >= 7 && countDigits(v) <= 15, {
        error: "Ese teléfono no parece válido.",
      }),
  ),
  services: z
    .array(
      z.string().refine((s) => serviceOptions.includes(s), {
        error: "Selecciona un servicio de la lista.",
      }),
      { error: "Selecciona al menos un servicio." },
    )
    .min(1, { error: "Selecciona al menos un servicio." })
    .max(serviceOptions.length, { error: "Selecciona un servicio de la lista." })
    .transform((list) => [...new Set(list)]),
  budget: z
    .string()
    .refine((b) => b === "" || budgetRanges.includes(b), {
      error: "Selecciona un rango de la lista.",
    })
    .default(""),
  message: z.preprocess(
    (v) => (typeof v === "string" ? normalizeMultiLine(v) : v),
    z
      .string({ error: "Cuéntanos brevemente sobre tu proyecto." })
      .min(1, { error: "Cuéntanos brevemente sobre tu proyecto.", abort: true })
      .max(QUOTE_LIMITS.message, { error: maxMessage(QUOTE_LIMITS.message) }),
  ),
});

export type QuoteFieldsInput = z.input<typeof quoteFieldsSchema>;
export type QuoteFields = z.output<typeof quoteFieldsSchema>;
export type QuoteField = keyof QuoteFields;

/** Max lengths for the optional first-touch attribution (characters). */
export const ATTRIBUTION_LIMITS = {
  utm: 150,
  clickId: 255,
  landingPage: 300,
  referrer: 300,
} as const;

/** Single-line text, clamped. Anything else (or empty) becomes `undefined`. */
function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string" || value.length > 4 * max) return undefined;
  const clean = normalizeSingleLine(value);
  return clean ? clean.slice(0, max) : undefined;
}

/** gclid / fbclid: URL-safe token characters only. */
function cleanClickId(value: unknown): string | undefined {
  const clean = cleanText(value, ATTRIBUTION_LIMITS.clickId);
  return clean && /^[\w.-]+$/.test(clean) ? clean : undefined;
}

/** Same-site path only (no query, no fragment, no scheme / host). */
function cleanLandingPage(value: unknown): string | undefined {
  const clean = cleanText(value, ATTRIBUTION_LIMITS.landingPage);
  return clean && /^\/(?!\/)[^\s?#\\]*$/.test(clean) ? clean : undefined;
}

/**
 * External referrer reduced to `origin + pathname`: query strings and
 * fragments can carry personal data (search terms, emails, tokens).
 */
export function cleanReferrer(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2048) return undefined;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    if (url.username || url.password) return undefined;
    const reduced = `${url.origin}${url.pathname === "/" ? "" : url.pathname}`;
    return reduced.length <= ATTRIBUTION_LIMITS.referrer ? reduced : undefined;
  } catch {
    return undefined;
  }
}

const lenient = (fn: (value: unknown) => string | undefined) => z.unknown().transform(fn).optional();
const utmField = lenient((v) => cleanText(v, ATTRIBUTION_LIMITS.utm));

/**
 * First-touch attribution captured in the browser (sessionStorage, no
 * cookies; see app/cotizar/attribution.ts). Every field is optional and
 * LENIENT: a malformed value is dropped instead of rejecting the lead.
 * Unknown keys drop the whole object (the lead itself still goes through).
 */
export const quoteAttributionSchema = z.strictObject({
  utmSource: utmField,
  utmMedium: utmField,
  utmCampaign: utmField,
  utmTerm: utmField,
  utmContent: utmField,
  gclid: lenient(cleanClickId),
  fbclid: lenient(cleanClickId),
  landingPage: lenient(cleanLandingPage),
  referrer: lenient(cleanReferrer),
});

export type QuoteAttribution = Partial<Record<keyof z.output<typeof quoteAttributionSchema>, string>>;
export const QUOTE_ATTRIBUTION_KEYS = Object.keys(quoteAttributionSchema.shape) as (keyof QuoteAttribution)[];

/** Parses untrusted attribution; returns only the fields that survived (or `undefined`). */
export function parseAttribution(value: unknown): QuoteAttribution | undefined {
  if (value === undefined || value === null) return undefined;
  const parsed = quoteAttributionSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const out: QuoteAttribution = {};
  for (const key of QUOTE_ATTRIBUTION_KEYS) {
    const v = parsed.data[key];
    if (v) out[key] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Full body of POST /api/quote: the visitor fields plus request metadata.
 * `strictObject` rejects unknown keys (no silent extra data).
 */
export const quoteRequestSchema = z.strictObject({
  ...quoteFieldsSchema.shape,
  /** Client-generated UUID, stable across retries of the same submission. */
  idempotencyKey: z.uuid({ error: "Solicitud inválida." }),
  /** Cloudflare Turnstile token (verified server-side; empty -> 400). */
  turnstileToken: z.string().max(2048).default(""),
  /** Honeypot: hidden from humans, must stay empty. */
  [QUOTE_HONEYPOT_FIELD]: z.string().max(500).default(""),
  /** Milliseconds between form mount and submit, measured in the browser. */
  elapsedMs: z.number().int().min(0).max(7 * 24 * 60 * 60 * 1000),
  /** Optional first-touch UTMs, click ids, landing page and referrer (lenient). */
  attribution: z.unknown().transform(parseAttribution).optional(),
});

export type QuoteRequest = z.output<typeof quoteRequestSchema>;

export type QuoteFieldErrors = Partial<Record<QuoteField, string>>;

const FIELD_KEYS = new Set<string>(Object.keys(quoteFieldsSchema.shape));

/** First error message per visitor field (other keys are ignored). */
export function toFieldErrors(error: z.ZodError): QuoteFieldErrors {
  const out: QuoteFieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key !== "string" || !FIELD_KEYS.has(key)) continue;
    const field = key as QuoteField;
    if (!out[field]) out[field] = issue.message;
  }
  return out;
}
