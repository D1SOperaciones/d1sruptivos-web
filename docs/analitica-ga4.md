# Analítica: GA4 y eventos de conversión

Responsable: analytics-tracking. Código: `web/src/lib/analytics/`, `web/src/components/analytics/`.
Depende del banner de consentimiento (`docs/consentimiento-cookies.md`).

## Cómo funciona

- **Carga:** `GoogleAnalytics.tsx` (Client Component) inserta `gtag.js` con `next/script` (`afterInteractive`) **solo** si existe `NEXT_PUBLIC_GA_MEASUREMENT_ID` **y** el visitante concedió *Analítica*. Antes de eso no hay ninguna petición a `googletagmanager.com` ni a `google-analytics.com`.
- **Consent Mode v2:** los defaults (todo `denied`) se fijan en un script inline al inicio del `<head>`; al aceptar se envía `consent update`. Si el visitante retira el consentimiento, se activa `window['ga-disable-<ID>'] = true` (gtag deja de enviar) y se borran las cookies `_ga*`.
- **Page views:** el `config` envía el primero; las navegaciones del App Router las registra la *medición mejorada* de GA4 (“Cambios de página basados en eventos del historial del navegador”, activa por defecto). No se envían `page_view` manuales para no duplicar.
- **Sin ID:** no se carga nada. En `next dev` cada `track()` se registra en la consola del navegador (`[analytics] <evento> (…)`).

### Por qué `next/script` y no `@next/third-parties/google`

`@next/third-parties` sigue marcado como **experimental** en la documentación de Next 16, sería una dependencia nueva y su `<GoogleAnalytics>` carga `gtag.js` en cuanto se monta: para condicionarlo al consentimiento habría que envolverlo igual que hacemos aquí, y no controla el orden `consent default → update → config`. Con `next/script` son ~30 líneas propias, sin dependencias.

## Eventos (única entrada: `track()` en `web/src/lib/analytics/track.ts`)

| Evento | Cuándo | Parámetros enviados a GA4 |
| --- | --- | --- |
| `generate_lead` | Respuesta `2xx` de `POST /api/quote` (real o simulada) en `/cotizar`. Nunca en error. | `services` (servicios elegidos, separados por coma, máx. 100 car.), `budget` (rango elegido o `not_specified`) |
| `click_whatsapp` | Clic en el botón flotante de WhatsApp (o en cualquier elemento con `data-analytics-event="click_whatsapp"`). | `location` (p. ej. `floating_button`) |
| `view_case` | Clic en un enlace a `/portafolio/[slug]` (grid de Portafolio, marquee de logos, navegación entre casos). | `case_slug`, `location` (`portafolio`, `client_marquee`, `footer`, ruta…) |
| `click_contact` | Clic en un enlace `tel:` o `mailto:` (Footer u otros). | `method` (`phone` \| `email`), `location` |

- **Sin datos personales:** nombre, empresa, email, teléfono y mensaje **nunca** se envían (hay un test E2E que lo verifica sobre todo el `dataLayer`).
- `view_case` y `click_contact` se detectan con un único listener delegado (`AnalyticsClickTracker.tsx`), así los Server Components no necesitan código cliente. `location` sale del atributo `data-analytics-location` más cercano, o de `footer` / `header` / `section[id]`.
- Botón de WhatsApp (lo monta frontend-engineer): `track("click_whatsapp", { location: "floating_button" })` en su `onClick`. Usar **o** la llamada **o** el atributo `data-analytics-event`, nunca ambos (contaría doble). Los enlaces `wa.me` no se detectan automáticamente.

## Configurar la propiedad (Pendiente humano: Armando)

1. [analytics.google.com](https://analytics.google.com) → Administrar → **Crear propiedad** “D1SRUPTIVOS – Sitio web”. Zona horaria *México – Ciudad de México*, moneda *MXN*.
2. **Flujo de datos → Web**: URL `https://www.d1sruptivos.com`. Copiar el **ID de medición** (`G-XXXXXXXXXX`).
3. En el flujo, **Medición mejorada**: dejar activo; en *Vistas de página → Configuración avanzada* confirmar “Cambios de página basados en eventos del historial del navegador”. Se puede desactivar “Clics salientes” si se prefiere (no afecta a nuestros eventos).
4. **Retención de datos** (Administrar → Recopilación y modificación de datos → Retención): 14 meses.
5. **Indicadores de Google** (Google signals): dejar desactivados salvo que se decida lo contrario (dependen además del consentimiento de marketing).
6. **Eventos clave:** Administrar → Visualización de datos → Eventos clave → “Nuevo evento clave” → `generate_lead`. (También se puede marcar desde *Eventos* cuando ya aparezca la primera vez.) Opcional: `click_whatsapp`.
7. **Dimensiones personalizadas** (Administrar → Definiciones personalizadas → Crear, ámbito *Evento*) para poder reportar los parámetros: `services`, `budget`, `case_slug`, `location`, `method`.
8. **Filtro de tráfico interno** (opcional): Flujo → Configurar etiqueta → Definir tráfico interno con la IP de la oficina.

## Variables en Hostinger (hPanel)

hPanel → Websites → app Node.js → **Environment variables** (tabla completa: `docs/deploy-hostinger.md`, sección 5).

| Variable | Apps | Valor |
| --- | --- | --- |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | **Producción** | `G-XXXXXXXXXX` de la propiedad |

- Dejarla **sin definir en staging** para no ensuciar la propiedad de producción (o crear una propiedad aparte para staging).
- Es pública (no es secreto) y se lee en **build**: guardar la variable en hPanel redespliega la app (si no, *Deployments → Redeploy*).
- Un valor con formato inválido se ignora (no se carga GA y se avisa en el log del build).

## Verificar (DebugView y Tiempo real)

1. Con la variable configurada, abrir el sitio y **Aceptar todo** (o Configurar → Analítica).
2. Activar depuración: extensión *Google Analytics Debugger* o abrir el sitio desde [Tag Assistant](https://tagassistant.google.com/).
3. GA4 → Administrar → **DebugView**: deben aparecer `page_view`, y al interactuar `view_case` (clic en un caso), `click_contact` (clic en el email/teléfono del Footer), `click_whatsapp` (botón flotante) y `generate_lead` (enviar `/cotizar`).
4. Informes → **Tiempo real**: los 4 eventos aparecen en “Recuento de eventos por nombre” en ~1 minuto.
5. Prueba negativa: en ventana privada, elegir “Solo necesarias” → en DevTools › Network filtrar `google` → no debe haber ninguna petición.

## Pruebas automáticas

`web/e2e/analytics.spec.ts` (gtag.js se sustituye por un stub con `page.route`; el build de E2E usa el ID falso `G-E2ETEST000` definido en `playwright.config.ts`):

- sin consentimiento de analítica: ni `gtag.js` ni eventos, aunque se hagan todas las interacciones y se envíe el formulario;
- primera visita: `gtag.js` solo tras aceptar, con `consent update` antes de `config`;
- con consentimiento: los 4 eventos con sus parámetros exactos; `generate_lead` solo en éxito y sin datos personales en el `dataLayer`;
- al retirar el consentimiento: `ga-disable` activo y no se envían más eventos.
