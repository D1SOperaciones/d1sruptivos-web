# Consentimiento de cookies (banner propio + Google Consent Mode v2)

Responsable: analytics-tracking. Código en `web/src/lib/consent/` y `web/src/components/consent/`.

## Por qué un banner propio (y no Cookiebot / CookieYes)

- **Peso y rendimiento:** Cookiebot/CookieYes cargan un script de terceros de 50–150 KB, bloqueante o casi, en *todas* las páginas (y su propio CDN es otra petición a terceros antes del consentimiento). El banner propio es un Client Component pequeño dentro del bundle de Next (sin dependencias).
- **Alcance:** el sitio solo usa dos proveedores opcionales (GA4 y Meta Pixel) y dos categorías. No hace falta escaneo automático de cookies ni geolocalización.
- **Costo:** los planes gratuitos limitan páginas/visitas y ponen su marca.
- **Control:** la regla “sin consentimiento, cero requests a Google/Meta” se garantiza en nuestro código y se prueba con Playwright (`web/e2e/consent.spec.ts`).
- Si en el futuro se requiere registro probatorio del consentimiento (consent log) o muchos más proveedores, reevaluar un CMP certificado por Google (IAB TCF).

## Comportamiento

| Acción del visitante | Resultado |
| --- | --- |
| Primera visita | Banner abajo (ancho completo en móvil, tarjeta abajo-izquierda en ≥ 640 px). Todo denegado. |
| “Aceptar todo” | `analytics` y `marketing` concedidos. |
| “Solo necesarias” | Todo denegado (misma prominencia visual que “Aceptar todo”). |
| “Configurar” | Casillas Analítica / Marketing (Necesarias fija y deshabilitada) + “Guardar preferencias”. |
| Esc | Cierra sin guardar (nada se concede). En la vista Configurar de primera visita, vuelve a la vista principal. |
| Footer → “Preferencias de cookies” | Reabre en la vista de preferencias con la elección actual, mueve el foco al banner y, al cerrar, lo devuelve al botón. |

Accesibilidad: es una **región no modal** (`<section aria-labelledby aria-describedby>`), no bloquea la navegación ni atrapa el foco; está al inicio del `<body>` para que el teclado la alcance primero. Posición `fixed` → no genera CLS.

El copy es provisional (`TODO(legal)` en `ConsentBanner.tsx`): validarlo con el abogado junto con la sección `#cookies` del Aviso de privacidad.

## Contrato de la cookie (fuente única de verdad)

| Atributo | Valor |
| --- | --- |
| Nombre | `d1s_consent` |
| Valor | `v1:a<0\|1>:m<0\|1>:<segundos unix de la decisión>` — p. ej. `v1:a1:m0:1759190400` |
| Atributos | `Path=/; Max-Age=15552000` (180 días); `SameSite=Lax`; `Secure` en https; host-only; legible por JS (no `HttpOnly`) |

- `a` = analítica (GA4), `m` = marketing (Meta Pixel / CAPI).
- Valor ausente, mal formado o de otra versión ⇒ **sin decisión** ⇒ todo denegado y se vuelve a mostrar el banner. Para volver a preguntar a todos (nuevo proveedor o categoría), incrementar `CONSENT_VERSION` en `web/src/lib/consent/consent.ts`.
- Al ser de primera parte y `SameSite=Lax`, viaja en el `POST /api/quote` del formulario. **En servidor**, usar el helper isomórfico:

```ts
import { CONSENT_COOKIE_NAME, hasMarketingConsent } from "@/lib/consent/consent";
const marketingOk = hasMarketingConsent(request.cookies.get(CONSENT_COOKIE_NAME)?.value);
```

## API en el cliente

`web/src/lib/consent/browser.ts` (solo Client Components):

- `useConsent()` → `{ hydrated, stored }` (`stored` = `{ analytics, marketing, decidedAt } | null`).
- `hasConsent("analytics" | "marketing")` para código fuera de React.
- `saveConsent(choice)` escribe la cookie, envía `gtag('consent','update', …)` y notifica a los cargadores.
- `openConsentPreferences(trigger?)` reabre el banner (lo usa `CookiePreferencesButton`).

## Google Consent Mode v2

`ConsentModeDefault` (Server Component) inserta un `<script>` inline como **primer hijo del `<head>`**:

1. define `dataLayer` y `gtag` (sin red);
2. `gtag('consent','default', { ad_storage, ad_user_data, ad_personalization, analytics_storage: 'denied' })` y `ads_data_redaction: true`;
3. si ya hay una decisión válida en la cookie, `gtag('consent','update', …)` inmediatamente.

Además de Consent Mode, los scripts de Google y Meta **no se descargan** hasta que existe el consentimiento de su categoría (modo “básico”): sin consentimiento no hay ni pings sin cookies.

## Botón flotante (WhatsApp) y el banner

Mientras el banner está visible y ocupa la esquina inferior derecha (móvil, ancho completo), publica su altura en la variable CSS `--consent-banner-height` de `<html>`; en otro caso vale `0px` (default en `globals.css`). El botón flotante debe usar:

```css
bottom: calc(1.5rem + var(--consent-banner-height, 0px));
```

En ≥ 640 px el banner es una tarjeta abajo-izquierda que deja libres al menos 96 px a la derecha, por lo que la variable queda en `0px`.

## Pruebas

`web/e2e/consent.spec.ts`: sin decisión y con “Solo necesarias” → cero requests a `googletagmanager.com`, `google-analytics.com`, `connect.facebook.net`, `facebook.com/tr`; persistencia tras recarga; reabrir desde el Footer; Esc; teclado; versión antigua ⇒ vuelve a preguntar; variable CSS.

Las demás pruebas usan el fixture compartido `web/e2e/fixtures.ts`, que siembra la cookie como “Solo necesarias” para que el banner no tape la UI (`test.use({ consent: null })` simula primera visita).
