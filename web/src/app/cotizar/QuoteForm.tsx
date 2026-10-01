"use client";

import { useState } from "react";
import Link from "next/link";
import { serviceOptions } from "@/lib/data";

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

const budgetRanges = [
  "Menos de $15,000 MXN",
  "$15,000 - $35,000 MXN",
  "$35,000 - $75,000 MXN",
  "Más de $75,000 MXN",
  "Prefiero platicarlo primero",
];

type Status = "idle" | "submitting" | "success";

export default function QuoteForm() {
  const [form, setForm] = useState<FormState>(initialState);
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [status, setStatus] = useState<Status>("idle");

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

  function validate(): boolean {
    const next: Partial<Record<keyof FormState, string>> = {};

    if (!form.name.trim()) next.name = "Cuéntanos tu nombre completo.";
    if (!form.company.trim()) next.company = "¿Cómo se llama tu empresa o marca?";
    if (!form.email.trim()) {
      next.email = "Necesitamos un email para contactarte.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      next.email = "Ese email no parece válido.";
    }
    if (!form.phone.trim()) next.phone = "Déjanos un teléfono o WhatsApp.";
    if (form.services.length === 0) next.services = "Selecciona al menos un servicio.";
    if (!form.message.trim()) next.message = "Cuéntanos brevemente sobre tu proyecto.";

    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    setStatus("submitting");
    // Simulación de envío: aún no hay backend/servicio de formularios conectado.
    await new Promise((resolve) => setTimeout(resolve, 1200));
    setStatus("success");
  }

  if (status === "success") {
    return (
      <div className="rounded-2xl border border-primary/40 bg-primary/10 p-8 text-center">
        <h2 className="font-heading text-2xl font-bold uppercase">
          ¡Cotización enviada!
        </h2>
        <p className="mt-3 text-white/70">
          Gracias {form.name.split(" ")[0]}, recibimos tu solicitud. Te
          contactaremos pronto para platicar sobre tu proyecto.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="Nombre completo" error={errors.name}>
          <input
            type="text"
            value={form.name}
            onChange={(e) => updateField("name", e.target.value)}
            className={inputClass(!!errors.name)}
            placeholder="Tu nombre"
          />
        </Field>

        <Field label="Empresa / marca" error={errors.company}>
          <input
            type="text"
            value={form.company}
            onChange={(e) => updateField("company", e.target.value)}
            className={inputClass(!!errors.company)}
            placeholder="Nombre de tu marca"
          />
        </Field>

        <Field label="Email" error={errors.email}>
          <input
            type="email"
            value={form.email}
            onChange={(e) => updateField("email", e.target.value)}
            className={inputClass(!!errors.email)}
            placeholder="tu@email.com"
          />
        </Field>

        <Field label="Teléfono / WhatsApp" error={errors.phone}>
          <input
            type="tel"
            value={form.phone}
            onChange={(e) => updateField("phone", e.target.value)}
            className={inputClass(!!errors.phone)}
            placeholder="+52 33 0000 0000"
          />
        </Field>
      </div>

      <fieldset>
        <legend className="mb-3 text-sm font-medium text-white/80">
          ¿Qué servicios te interesan?
        </legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {serviceOptions.map((service) => (
            <label
              key={service}
              className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm transition-colors hover:border-primary/60"
            >
              <input
                type="checkbox"
                checked={form.services.includes(service)}
                onChange={() => toggleService(service)}
                className="h-4 w-4 accent-[#0000ff]"
              />
              {service}
            </label>
          ))}
        </div>
        {errors.services && <p className="mt-2 text-xs text-red-400">{errors.services}</p>}
      </fieldset>

      <Field label="Presupuesto estimado (opcional)">
        <select
          value={form.budget}
          onChange={(e) => updateField("budget", e.target.value)}
          className={inputClass(false)}
        >
          <option value="">Selecciona un rango</option>
          {budgetRanges.map((range) => (
            <option key={range} value={range}>
              {range}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Cuéntanos sobre tu proyecto" error={errors.message}>
        <textarea
          rows={5}
          value={form.message}
          onChange={(e) => updateField("message", e.target.value)}
          className={inputClass(!!errors.message)}
          placeholder="¿Qué necesitas lograr con este proyecto?"
        />
      </Field>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        <button
          type="submit"
          disabled={status === "submitting"}
          aria-describedby="quote-privacy-note"
          className="glow-cta w-full shrink-0 rounded-full bg-primary px-8 py-3.5 text-sm font-semibold text-white hover:scale-[1.02] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {status === "submitting" ? "Enviando..." : "Enviar solicitud"}
        </button>
        <p id="quote-privacy-note" className="text-xs text-white/50">
          Al enviar aceptas nuestro{" "}
          <Link
            href="/aviso-de-privacidad"
            className="font-semibold text-white/80 underline underline-offset-2 transition-colors hover:text-white"
          >
            Aviso de privacidad
          </Link>
          .
        </p>
      </div>
    </form>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm font-medium text-white/80">{label}</span>
      {children}
      {error && <span className="mt-1.5 block text-xs text-red-400">{error}</span>}
    </label>
  );
}

function inputClass(hasError: boolean) {
  return `w-full rounded-xl border bg-white/[0.03] px-4 py-3 text-sm text-white placeholder:text-white/30 outline-none transition-colors focus:border-primary ${
    hasError ? "border-red-400/60" : "border-white/10"
  }`;
}
