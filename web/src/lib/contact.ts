/**
 * Public business/contact data of D1SRUPTIVOS, shared by the Footer and the
 * structured data (JSON-LD). Only real data already published on the site.
 *
 * TODO(contenido): dirección completa (calle, número, colonia, C.P.), horarios
 * de atención y URL canónica de la página de Facebook (hoy solo hay un enlace
 * de "compartir"). Cuando existan, agregarlos aquí y al JSON-LD.
 */

export const FOUNDING_YEAR = 2020;
export const CONTACT_EMAIL = "d1sruptivos.int@gmail.com";
export const CONTACT_PHONE = "+52 81 3576 7473";

/** City-level location (no street address published yet). */
export const LOCATION = {
  locality: "Monterrey",
  region: "Nuevo León",
  countryCode: "MX",
} as const;

/** Location as displayed in the Footer. */
export const LOCATION_LABEL = `${LOCATION.locality}, ${LOCATION.region}.`;

/**
 * WhatsApp number for wa.me links: E.164 digits only, without "+".
 * Derived from the public phone so both never drift apart. It is public data
 * (already printed in the Footer), so it lives here and not in an env var.
 *
 * TODO(contenido): confirmar que es el número de WhatsApp Business. Si el de
 * WhatsApp es otro, reemplazar por el literal (p. ej. "52XXXXXXXXXX").
 */
export const WHATSAPP_NUMBER = CONTACT_PHONE.replace(/\D/g, "");

/** TODO(contenido): validar mensaje con Armando. */
export const WHATSAPP_DEFAULT_MESSAGE =
  "Hola D1SRUPTIVOS, quiero información para cotizar un proyecto.";

/**
 * Message used on a case study page. Only interpolates the client name that is
 * already published in data.ts.
 * TODO(contenido): validar mensaje con Armando.
 */
export function whatsappCaseMessage(client: string): string {
  return `Hola D1SRUPTIVOS, vi el caso de ${client} y quiero información para cotizar un proyecto.`;
}

/** Builds a `https://wa.me/<number>?text=<message>` link. */
export function whatsappHref(message: string = WHATSAPP_DEFAULT_MESSAGE): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
