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
