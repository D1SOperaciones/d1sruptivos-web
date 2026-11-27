"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { budgetRanges, serviceOptions } from "@/lib/data";
import TurnstileWidget from "./TurnstileWidget";
import { captureFirstTouch, readAttribution } from "./attribution";
import { track } from "@/lib/analytics/track";
import { QUOTE_HONEYPOT_FIELD, QUOTE_TURNSTILE_ACTION } from "@/lib/quote-common";
import type { QuoteFieldErrors, QuoteFieldsInput } from "@/lib/quote-schema";

/**
 * The Zod validation (quote-schema.ts, ~90 KB gzip) is only needed on submit,
 * so it is not part of the page's initial JavaScript: it is fetched when the
 * visitor starts using the form (see warmUpValidation) and awaited on submit.
 */
const loadValidation = () => import("@/lib/quote-schema");

interface FormState {
  name: string;
  company: string;
  email: string;
  phone: string;
  services: string[];
  budget: string;
  message: string;
}

const initialState: FormState = {
  name: "",
  company: "",
  email: "",
  phone: "",
  services: [],
  budget: "",
  message: "",
};

type Status = "idle" | "submitting" | "success" | "error";

const QUOTE_ENDPOINT = "/api/quote";

/** UI copy per server outcome. Server messages are never rendered verbatim. */
const errorMessages = {
  validation: "Revisa los campos marcados e intenta de nuevo.",
  invalid: "No pudimos procesar tu solicitud. Recarga la página e intenta de nuevo.",
  inProgress: "Tu solicitud se está procesando. Espera unos segundos e intenta de nuevo.",
  rateLimited:
    "Recibimos varias solicitudes desde tu conexión. Espera un rato e intenta de nuevo, o escríbenos por redes sociales.",
  unavailable:
    "El formulario no está disponible en este momento. Intenta más tarde o escríbenos por redes sociales.",
  generic: "No pudimos enviar tu solicitud. Revisa tu conexión e intenta de nuevo.",
  verification: "Completa la verificación de seguridad (arriba del botón) e intenta de nuevo.",
  verificationUnavailable:
    "La verificación de seguridad no cargó. Desactiva bloqueadores para este sitio, recarga la página o escríbenos por redes sociales.",
} as const;

/** RFC 4122 v4 UUID; falls back to getRandomValues on older browsers. */
function newIdempotencyKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

interface ErrorBody {
  fieldErrors?: QuoteFieldErrors;
  verificationFailed?: boolean;
}

async function readErrorBody(res: Response): Promise<ErrorBody> {
  const out: ErrorBody = {};
  try {
    const data: unknown = await res.json();
    if (!data || typeof data !== "object") return out;
    if ("error" in data && data.error === "verification_failed") out.verificationFailed = true;
    if ("fieldErrors" in data) {
      const fieldErrors = (data as { fieldErrors: unknown }).fieldErrors;
      if (fieldErrors && typeof fieldErrors === "object") {
        const clean: QuoteFieldErrors = {};
        for (const [k, v] of Object.entries(fieldErrors)) {
          if (typeof v === "string" && k in initialState) clean[k as keyof QuoteFieldErrors] = v;
        }
        out.fieldErrors = clean;
      }
    }
  } catch {
    // Non-JSON error body: ignore, the status code is enough.
  }
  return out;
}

function messageForStatus(status: number, body: ErrorBody, hasFieldErrors: boolean): string {
  if (status === 400 && hasFieldErrors) return errorMessages.validation;
  if (status === 400 && body.verificationFailed) return errorMessages.verification;
  if (status === 409) return errorMessages.inProgress;
  if (status === 429) return errorMessages.rateLimited;
  if (status === 503) return errorMessages.unavailable;
  if (status >= 400 && status < 500) return errorMessages.invalid;
  return errorMessages.generic;
}

export default function QuoteForm({ turnstileSiteKey }: { turnstileSiteKey: string | null }) {
  const [form, setForm] = useState<FormState>(initialState);
  const [errors, setErrors] = useState<QuoteFieldErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [simulated, setSimulated] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileFailed, setTurnstileFailed] = useState(false);
  const [turnstileReset, setTurnstileReset] = useState(0);
  // Honeypot value: humans never see the field, bots tend to fill it.
  const [honeypot, setHoneypot] = useState("");
  // One key per form instance, reused on retries so the server can de-duplicate.
  const idempotencyKeyRef = useRef<string | null>(null);
  // Synchronous guard against double submits (Enter + click, double click).
  const inFlightRef = useRef(false);
  // When the form became interactive (for the minimum fill time check).
  const mountedAtRef = useRef<number | null>(null);
  useEffect(() => {
    mountedAtRef.current = performance.now();
    // No-op if the global AttributionTracker already stored the first touch.
    captureFirstTouch();
  }, []);

  /**
   * Fetches the validation chunk as soon as the visitor starts using the
   * form (first focus or press inside it), so it is ready long before the
   * submit (which awaits it anyway). Visitors who only read the page never
   * download or evaluate Zod.
   */
  function warmUpValidation() {
    loadValidation().catch(() => {
      // Retried on submit.
    });
  }

  // a11y: after a failed validation, move focus to the first invalid field
  // (its error is announced through aria-describedby). Bumped on each attempt.
  const formRef = useRef<HTMLFormElement>(null);
  const [focusErrorSignal, setFocusErrorSignal] = useState(0);
  useEffect(() => {
    if (focusErrorSignal === 0) return;
    formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [focusErrorSignal]);

  // a11y: the success panel replaces the form, so focus moves to its heading
  // instead of being dropped on <body>.
  const successHeadingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (status === "success") successHeadingRef.current?.focus();
  }, [status]);

  /** id / aria-invalid / aria-describedby for a field and its error message. */
  function a11yProps(field: keyof FormState) {
    const invalid = !!errors[field];
    return {
      id: `quote-${field}`,
      "aria-invalid": invalid,
      "aria-describedby": invalid ? `quote-${field}-error` : undefined,
    };
  }

  const handleToken = useCallback((token: string | null) => {
    setTurnstileToken(token);
    if (token) setTurnstileFailed(false);
  }, []);
  const handleTurnstileError = useCallback(() => setTurnstileFailed(true), []);

  function updateField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  function toggleService(service: string) {
    setForm((prev) => ({
      ...prev,
      services: prev.services.includes(service)
        ? prev.services.filter((s) => s !== service)
        : [...prev.services, service],
    }));
    setErrors((prev) => ({ ...prev, services: undefined }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (inFlightRef.current) return;
    // Taken before awaiting the validation chunk, so a double submit cannot
    // slip in while it loads. Released on every early return below.
    inFlightRef.current = true;

    let validation: Awaited<ReturnType<typeof loadValidation>>;
    try {
      validation = await loadValidation();
    } catch {
      inFlightRef.current = false;
      setSubmitError(errorMessages.generic);
      setStatus("error");
      return;
    }

    const input: QuoteFieldsInput = form;
    const parsed = validation.quoteFieldsSchema.safeParse(input);
    if (!parsed.success) {
      inFlightRef.current = false;
      setSubmitError(null);
      setStatus("idle");
      setErrors(validation.toFieldErrors(parsed.error));
      setFocusErrorSignal((n) => n + 1);
      return;
    }
    setErrors({});

    if (!turnstileSiteKey || turnstileFailed) {
      inFlightRef.current = false;
      setSubmitError(errorMessages.verificationUnavailable);
      setStatus("error");
      return;
    }
    if (!turnstileToken) {
      inFlightRef.current = false;
      setSubmitError(errorMessages.verification);
      setStatus("error");
      return;
    }

    idempotencyKeyRef.current ??= newIdempotencyKey();
    setStatus("submitting");
    setSubmitError(null);

    const elapsedMs = Math.max(
      0,
      Math.round(performance.now() - (mountedAtRef.current ?? performance.now())),
    );

    try {
      const res = await fetch(QUOTE_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsed.data,
          idempotencyKey: idempotencyKeyRef.current,
          turnstileToken,
          [QUOTE_HONEYPOT_FIELD]: honeypot,
          elapsedMs,
          attribution: readAttribution(),
        }),
      });

      if (res.ok) {
        const data: unknown = await res.json().catch(() => null);
        setSimulated(
          !!data && typeof data === "object" && "simulated" in data && data.simulated === true,
        );
        setStatus("success");
        // Conversion: selected options only, never personal data. The
        // idempotency key doubles as the Meta event_id (Pixel/CAPI dedup).
        track(
          "generate_lead",
          { services: parsed.data.services, budget: parsed.data.budget },
          { eventId: idempotencyKeyRef.current ?? undefined },
        );
        return;
      }

      const body = await readErrorBody(res);
      const hasFieldErrors = !!body.fieldErrors && Object.keys(body.fieldErrors).length > 0;
      if (hasFieldErrors) {
        setErrors(body.fieldErrors ?? {});
        setFocusErrorSignal((n) => n + 1);
      }
      setSubmitError(messageForStatus(res.status, body, hasFieldErrors));
      setStatus("error");
      // Turnstile tokens are single-use: get a fresh one for the retry.
      setTurnstileToken(null);
      setTurnstileReset((n) => n + 1);
    } catch {
      setSubmitError(errorMessages.generic);
      setStatus("error");
      setTurnstileToken(null);
      setTurnstileReset((n) => n + 1);
    } finally {
      inFlightRef.current = false;
    }
  }

  if (status === "success") {
    return (
      <div
        role="status"
        className="rounded-2xl border border-primary/40 bg-primary/10 p-8 text-center"
      >
        <h2
          ref={successHeadingRef}
          tabIndex={-1}
          className="font-heading text-2xl font-bold uppercase outline-none"
        >
          ¡Cotización enviada!
        </h2>
        <p className="mt-3 text-text-secondary">
          Gracias {form.name.trim().split(" ")[0]}, recibimos tu solicitud. Te
          contactaremos pronto para platicar sobre tu proyecto.
        </p>
        {simulated && (
          <p className="mt-4 text-xs text-white/60">
            Modo de prueba: el servidor no tiene canales configurados y la solicitud no se envió.
          </p>
        )}
      </div>
    );
  }

  const submitting = status === "submitting";

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      onFocus={warmUpValidation}
      onPointerDown={warmUpValidation}
      noValidate
      aria-busy={submitting}
      data-verification={turnstileToken ? "ready" : "pending"}
      className="space-y-6"
    >
      <p className="text-sm text-white/60">
        Todos los campos son obligatorios, salvo los marcados como opcionales.
      </p>

      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Nombre completo" htmlFor="quote-name" error={errors.name} errorId="quote-name-error">
          <input
            {...a11yProps("name")}
            type="text"
            name="name"
            required
            autoComplete="name"
            value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            className={inputClass(!!errors.name)}
            placeholder="Tu nombre"
          />
        </Field>

        <Field label="Empresa / marca" htmlFor="quote-company" error={errors.company} errorId="quote-company-error">
          <input
            {...a11yProps("company")}
            type="text"
            name="company"
            required
            autoComplete="organization"
            value={form.company}
            onChange={(e) => updateField("company", e.target.value)}
            className={inputClass(!!errors.company)}
            placeholder="Nombre de tu marca"
          />
        </Field>

        <Field label="Email" htmlFor="quote-email" error={errors.email} errorId="quote-email-error">
          <input
            {...a11yProps("email")}
            type="email"
            name="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            className={inputClass(!!errors.email)}
            placeholder="tu@email.com"
          />
        </Field>

        <Field label="Teléfono / WhatsApp" htmlFor="quote-phone" error={errors.phone} errorId="quote-phone-error">
          <input
            {...a11yProps("phone")}
            type="tel"
            name="phone"
            required
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            className={inputClass(!!errors.phone)}
            placeholder="+52 33 0000 0000"
          />
        </Field>
      </div>

      <fieldset aria-describedby={errors.services ? "quote-services-error" : undefined}>
        <legend className="mb-3 text-sm font-medium text-text/80">
          ¿Qué servicios te interesan?
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {serviceOptions.map((service) => (
            <label
              key={service}
              className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-text/[0.03] px-4 py-3 text-sm transition-colors hover:border-primary/60 ${
                errors.services ? "border-red-400/60" : "border-text/35"
              }`}
            >
              <input
                type="checkbox"
                name="services"
                value={service}
                checked={form.services.includes(service)}
                onChange={() => toggleService(service)}
                aria-invalid={!!errors.services}
                aria-describedby={errors.services ? "quote-services-error" : undefined}
                className="h-4 w-4 accent-[#0000ff]"
              />
              {service}
            </label>
          ))}
        </div>
        {errors.services && (
          <p id="quote-services-error" className="mt-2 text-xs text-red-400">
            {errors.services}
          </p>
        )}
      </fieldset>

      <Field
        label="Presupuesto estimado (opcional)"
        htmlFor="quote-budget"
        error={errors.budget}
        errorId="quote-budget-error"
      >
        <select
          {...a11yProps("budget")}
          name="budget"
          value={form.budget}
          onChange={(e) => updateField("budget", e.target.value)}
          className={inputClass(!!errors.budget)}
        >
          <option value="">Selecciona un rango</option>
          {budgetRanges.map((range) => (
            <option key={range} value={range}>
              {range}
            </option>
          ))}
        </select>
      </Field>

      <Field
        label="Cuéntanos sobre tu proyecto"
        htmlFor="quote-message"
        error={errors.message}
        errorId="quote-message-error"
      >
        <textarea
          {...a11yProps("message")}
          name="message"
          required
          rows={5}
          value={form.message}
          onChange={(e) => updateField("message", e.target.value)}
          className={inputClass(!!errors.message)}
          placeholder="¿Qué necesitas lograr con este proyecto?"
        />
      </Field>

      {/*
        Honeypot: off-screen (not display:none, which some bots skip), hidden
        from assistive tech and out of the tab order. Must stay empty. The
        data-* attributes tell 1Password, LastPass and Bitwarden to skip it.
      */}
      <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label>
          No llenes este campo
          <input
            type="text"
            name={QUOTE_HONEYPOT_FIELD}
            tabIndex={-1}
            autoComplete="off"
            data-1p-ignore=""
            data-lpignore="true"
            data-bwignore=""
            data-form-type="other"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </label>
      </div>

      {turnstileSiteKey && (
        <TurnstileWidget
          siteKey={turnstileSiteKey}
          action={QUOTE_TURNSTILE_ACTION}
          resetSignal={turnstileReset}
          onToken={handleToken}
          onError={handleTurnstileError}
        />
      )}

      {status === "error" && submitError && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/40 bg-red-400/10 px-4 py-3 text-sm text-red-200"
        >
          {submitError}
        </div>
      )}

      {/* Always mounted so the change is announced (polite). */}
      <p role="status" aria-live="polite" className="sr-only">
        {submitting ? "Enviando tu solicitud…" : ""}
      </p>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <button
          type="submit"
          disabled={submitting}
          aria-describedby="quote-privacy-note"
          data-whatsapp-avoid
          className="glow-cta w-full shrink-0 rounded-full bg-primary px-8 py-3.5 text-sm font-semibold text-white hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {submitting ? "Enviando..." : status === "error" ? "Reintentar envío" : "Enviar solicitud"}
        </button>
        <p id="quote-privacy-note" className="text-xs text-white/50">
          Al enviar aceptas nuestro{" "}
          <Link
            href="/aviso-de-privacidad"
            className="font-semibold text-text/80 underline underline-offset-2 transition-colors hover:text-white"
          >
            Aviso de privacidad
          </Link>
          .
        </p>
      </div>
    </form>
  );
}

/**
 * Label + control + error. The label is explicit (htmlFor) and the error sits
 * outside it, so the accessible name stays short and the error is exposed as
 * the description (aria-describedby on the control).
 */
function Field({
  label,
  htmlFor,
  error,
  errorId,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  errorId: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-medium text-text/80">
        {label}
      </label>
      {children}
      {error && (
        <p id={errorId} className="mt-1.5 text-xs text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

// Border white/35 = 3.2:1 against the page (WCAG 1.4.11); focus ring comes
// from the global :focus-visible style.
function inputClass(hasError: boolean) {
  return `w-full rounded-xl border bg-text/[0.03] px-4 py-3 text-sm text-text placeholder:text-text/50 transition-colors focus:border-text ${
    hasError ? "border-red-400" : "border-text/35"
  }`;
}
