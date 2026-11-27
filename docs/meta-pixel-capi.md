# Meta Pixel + Conversions API (CAPI)

- **Cliente (hecho, analytics-tracking):** `web/src/components/analytics/MetaPixel.tsx`, `web/src/lib/analytics/meta-pixel.ts`, `Lead` en `web/src/lib/analytics/track.ts`.
- **Servidor (hecho, backend-forms):** `Lead` por CAPI desde `POST /api/quote` en `web/src/lib/quote/meta-capi.ts` (ver “Servidor: CAPI implementada”).

## Cliente: qué hace el Pixel

| Cuándo | Llamada | Notas |
| --- | --- | --- |
| Visitante con consentimiento de **Marketing** (al aceptar o en cada carga si ya aceptó) | `fbq('consent','grant')`, `fbq('set','autoConfig',false,ID)`, `fbq('init',ID)` y se carga `https://connect.facebook.net/en_US/fbevents.js` con `next/script` (`afterInteractive`) | `autoConfig=false`: Meta no rastrea botones/formularios por su cuenta. |
| Primera carga y cada navegación del App Router (cambio de `pathname`) | `fbq('track','PageView')` | Una vez por ruta. |
| Respuesta `2xx` de `POST /api/quote` | `fbq('track','Lead',{}, { eventID: <idempotencyKey> })` | Una sola vez por envío. Nunca en error. |
| El visitante retira Marketing (Footer → Preferencias de cookies) | `fbq('consent','revoke')` y se borran `_fbp` / `_fbc` | No se envían más eventos en la sesión. |

- Sin consentimiento de Marketing: **cero** peticiones a `connect.facebook.net` y `facebook.com/tr` (test E2E).
- **No** se usa el `<noscript><img src="https://www.facebook.com/tr?...">` del snippet oficial: dispararía sin consentimiento.
- **No** se usa *Advanced Matching* en el navegador ni se mandan datos del formulario al Pixel (`custom_data` vacío). El matching con datos personales, si se decide, se hace solo en CAPI (hasheado) y con consentimiento.
- Sin `NEXT_PUBLIC_META_PIXEL_ID` (o con formato inválido): no se carga nada; en `next dev` el `Lead` se registra en consola.

## Contrato de deduplicación Pixel ↔ CAPI (para backend-forms)

Meta deduplica cuando el navegador y el servidor envían el **mismo `event_name`** con el **mismo id** (`eventID` en el Pixel = `event_id` en CAPI) dentro de 48 h.

| Campo | Pixel (navegador) | CAPI (servidor) |
| --- | --- | --- |
| Evento | `Lead` | `event_name: "Lead"` |
| Id de deduplicación | `eventID` = `idempotencyKey` | `event_id` = **`body.idempotencyKey`** del `POST /api/quote` (UUID v4, ya validado por `quoteRequestSchema` en `web/src/lib/quote-schema.ts`). **No hay cambios en el schema.** |
| Hora | la pone el Pixel | `event_time`: segundos unix del servidor al aceptar la cotización |
| Origen | — | `action_source: "website"` |
| URL | la pone el Pixel | `event_source_url: \`${SITE_URL}/cotizar\`` (`SITE_URL` de `web/src/lib/site.ts`). No usar el `Referer` crudo: puede traer parámetros. |
| Navegador | `_fbp` / `_fbc` (cookies de primera parte del Pixel) | `user_data.fbp` = cookie `_fbp`; `user_data.fbc` = cookie `_fbc` (si existen); `client_ip_address` (misma IP que usa el rate limit, `getClientIp`); `client_user_agent` = header `User-Agent` |
| Datos personales | ninguno | Opcional y solo con consentimiento: `em` y `ph` normalizados (minúsculas / solo dígitos con lada país) y **SHA-256**. Requiere que el Aviso de privacidad lo contemple → validar con el abogado antes de activarlo. |

La clave es estable entre reintentos del mismo envío; el `Lead` del Pixel solo se dispara en la respuesta exitosa. En el servidor, enviar el CAPI **una vez** por clave (al completar la reclamación de idempotencia, no en las respuestas “replay”) y dentro de `after()` para no retrasar la respuesta.

### Consentimiento en el servidor (obligatorio)

El CAPI **solo** se envía si el visitante dio consentimiento de **Marketing**. La señal llega sola: la cookie de primera parte `d1s_consent` (`SameSite=Lax`, `Path=/`) viaja en el `POST /api/quote` del mismo origen.

- Nombre: `d1s_consent`
- Formato: `v1:a<0|1>:m<0|1>:<segundos unix>` (p. ej. `v1:a1:m1:1759190400`). `m1` = marketing concedido. Otra versión, ausente o mal formada ⇒ **sin consentimiento**.
- Contrato completo: `docs/consentimiento-cookies.md`.

`web/src/lib/consent/consent.ts` es isomórfico (sin APIs de navegador) y lo importa el módulo de CAPI.

## Servidor: CAPI implementada (backend-forms)

- **Código:** `web/src/lib/quote/meta-capi.ts` (`prepareMetaLead`, `buildMetaLeadEvent`, `sendMetaEvents`). Lo llama `web/src/lib/quote/handler.ts` (usado por `web/src/app/api/quote/route.ts`), **después** de `completeSubmission` y dentro de `after()`:

```ts
const metaLead = prepareMetaLead({
  request, quote, claim, delivered: outcome.delivered, ip, submittedAt,
  eventSourceUrl: `${SITE_URL}/cotizar`, strict: config.strict,
});
if (metaLead.send) schedule(metaLead.run); // schedule = after()
```

- **Endpoint:** `POST https://graph.facebook.com/v26.0/<NEXT_PUBLIC_META_PIXEL_ID>/events` (constante `META_GRAPH_API_VERSION`; v26.0 es la versión vigente según el changelog de Meta, publicada el 2026-07-29). El host es fijo; solo los tests inyectan otra URL **por parámetro** (nunca por env). Para subir de versión: leer el [changelog](https://developers.facebook.com/docs/graph-api/changelog) y cambiar la constante.
- **Petición:** JSON `{ data: [evento], access_token, test_event_code? }`. El token va en el **cuerpo**, no en la URL. Timeout **3 s**, `redirect: "error"`, `cache: "no-store"`.
- **Evento** (las cookies `_fbp`/`_fbc` se leen antes de responder; las demás cabeceras también):

```json
{
  "event_name": "Lead",
  "event_time": 1790791200,
  "event_id": "<idempotencyKey>",
  "action_source": "website",
  "event_source_url": "https://www.d1sruptivos.com/cotizar",
  "user_data": {
    "client_ip_address": "<getClientIp>",
    "client_user_agent": "<User-Agent>",
    "fbp": "<cookie _fbp, si existe y tiene formato fb.N.ts.valor>",
    "fbc": "<cookie _fbc, ídem>"
  }
}
```

Sin `custom_data` y **sin datos personales** por defecto. Si la IP es `unknown` o una cookie `_fbp`/`_fbc` no tiene el formato de Meta, ese campo se omite.

### Cuándo se envía (todas deben cumplirse)

| Condición | Si no se cumple |
| --- | --- |
| La petición reclamó la clave (`claim === "claimed"`) | Respuestas `duplicate` / `409`: no se envía (una vez por clave). |
| Un canal real recibió el lead (`outcome.delivered`: API de GHL, webhook de GHL o correo de respaldo SMTP) | Modo *simulado* (local sin ningún canal configurado) o `502`: no se envía. |
| Cookie `d1s_consent` con `m1` (`hasMarketingConsent`) | No se envía nada ni se registra nada del visitante. |
| `META_CAPI_ACCESS_TOKEN` y `NEXT_PUBLIC_META_PIXEL_ID` válidos | No se envía. Log `[quote] meta capi skipped: not configured` (`info` en local, `error` en production/staging). **No es 503**: la CAPI no es necesaria para capturar el lead. |

Errores (timeout, red, respuesta no 2xx, redirección) **nunca** afectan la respuesta: se registran como `[quote] meta capi failed` con la clave y, de la respuesta de Meta, solo el estado, el `type` y los códigos numéricos (el `message` de Meta puede repetir datos de entrada). El token nunca se registra. La CAPI se agenda con `after()` y corre **después** de responder al visitante (cabe en `maxDuration = 40` de `web/src/app/api/quote/route.ts`).

### Datos personales hasheados (desactivado: requiere aprobación legal)

`META_CAPI_SEND_HASHED_PII=true` (exactamente `true`) agrega `em` y `ph` en SHA-256, normalizados según Meta: email recortado y en minúsculas; teléfono solo dígitos, sin ceros iniciales y con lada de país (a los números de 10 dígitos se les antepone `52`, México). **No activarlo** hasta que el abogado confirme que el Aviso de privacidad cubre compartir estos datos con Meta. Aun activado, solo aplica con consentimiento de Marketing.

### Variables de entorno (ver `web/.env.example`)

| Variable | Alcance | Notas |
| --- | --- | --- |
| `NEXT_PUBLIC_META_PIXEL_ID` | pública (ya existe) | El mismo ID para Pixel y CAPI. No hay `META_PIXEL_ID` aparte. |
| `META_CAPI_ACCESS_TOKEN` | **servidor, SECRETO** | Nunca con `NEXT_PUBLIC_`. hPanel → app de producción → Environment variables (y la de staging si se quiere probar ahí). |
| `META_TEST_EVENT_CODE` | servidor, opcional | `TEST` + letras/dígitos. Mientras exista, los eventos del servidor van **solo** a *Probar eventos* y no cuentan. En producción solo durante una verificación (se registra un aviso); después, borrarlo. |
| `META_CAPI_SEND_HASHED_PII` | servidor, opcional | Apagado por defecto. Requiere aprobación legal. |

### Generar el token (Pendiente humano: Armando)

1. Events Manager → el conjunto de datos "D1SRUPTIVOS Web" → **Configuración**.
2. Sección **API de conversiones** → **Generar token de acceso** (Meta crea un usuario del sistema con permiso sobre el conjunto de datos).
3. Copiar el token **una sola vez** y cargarlo directo en Hostinger: hPanel → Websites → app de producción → **Environment variables** → `META_CAPI_ACCESS_TOKEN`. No pegarlo en chat, Trello ni commits.
4. Guardar (hPanel redespliega solo). Si el token se filtra: revocarlo en Business Manager (Usuarios del sistema) y generar otro.

## Configuración en Meta (Pendiente humano: Armando)

1. **Business Manager** (business.facebook.com) → Configuración del negocio → Orígenes de datos → **Conjuntos de datos / Píxeles** → Agregar → “D1SRUPTIVOS Web”. Copiar el **ID** → `NEXT_PUBLIC_META_PIXEL_ID` en hPanel (app de **producción**; se lee al compilar, guardar redespliega).
2. **Verificación de dominio:** Configuración del negocio → Seguridad de la marca → **Dominios** → Agregar `d1sruptivos.com` → método **registro TXT de DNS** (recomendado: no requiere código). Pasar el TXT a infra-devops para el DNS (ver `docs/dominio-dns.md`) y pulsar *Verificar*. Alternativa (si no hay acceso al DNS): etiqueta `<meta name="facebook-domain-verification">` → pedirla a analytics-tracking para agregarla vía `metadata.other`.
3. En Events Manager → el conjunto de datos → **Configuración**: “Coincidencia avanzada automática” **desactivada** (no mandamos datos personales desde el navegador); “Uso de cookies propias” activado.
4. Si Events Manager lo solicita, priorizar `Lead` en la configuración de eventos web del dominio verificado.
5. Generar el token de **Conversions API** y entregarlo a backend-forms por un canal seguro (no por chat/Trello) para cargarlo en hPanel.

## Verificar con Test Events (Pendiente humano)

1. Events Manager → el conjunto de datos → **Probar eventos** → “Confirmar los eventos de tu sitio web” → URL `https://www.d1sruptivos.com` → *Abrir sitio web*.
2. En el sitio: **Aceptar todo** (o Configurar → Marketing). Debe aparecer **PageView**; navegar a otra página → otro PageView.
3. Enviar una cotización de prueba en `/cotizar` → aparece **Lead** (Navegador).
4. **CAPI:** copiar el código `TEST…` de *Probar eventos* a `META_TEST_EVENT_CODE` en hPanel (guardar redespliega). Repetir la cotización con Marketing aceptado y con un canal real configurado (API o webhook de GHL, o SMTP de respaldo; en modo simulado no se envía CAPI). El mismo Lead aparece como **Navegador** y como **Servidor**; al abrir el evento, Meta lo marca **Deduplicado** (mismo `event_id` = clave de idempotencia). En hPanel → app → **Runtime Logs** aparece `[quote] meta capi lead sent` con `test: true`. Si aparece `[quote] meta capi failed`, revisar el código (190 = token inválido o revocado; 100 = parámetro inválido).
   - Al terminar: **borrar** `META_TEST_EVENT_CODE` en hPanel y guardar (redespliega; con el código puesto, los eventos del servidor no cuentan en producción).
5. Prueba negativa: ventana privada → “Solo necesarias” → en DevTools › Network filtrar `facebook` → ninguna petición; enviar cotización → ningún Lead en Test Events (ni del servidor, porque la cookie dice `m0`).
6. La extensión *Meta Pixel Helper* también muestra los eventos y el `eventID`.

## Pruebas automáticas

`web/e2e/meta-pixel.spec.ts` (fbevents.js se sustituye por un stub con `page.route`; el build E2E usa el ID falso `100000000000001` de `playwright.config.ts`):

- sin consentimiento de Marketing: ninguna petición a Meta y `fbq` no existe, aun tras un Lead;
- primera visita: nada hasta aceptar; luego `consent grant → autoConfig false → init → PageView`;
- PageView en carga y en cada navegación del App Router;
- `Lead` con `eventID` **igual** al `idempotencyKey` enviado a `/api/quote`, sin datos personales;
- sin Lead si la cotización falla; al retirar Marketing → `consent revoke` y no más PageView.

`web/e2e/meta-capi.spec.ts` (servidor; la Graph API se sustituye por un servidor HTTP local cuya URL se pasa **por parámetro**, nada sale a Meta):

- payload exacto: URL `/v26.0/<pixel>/events`, `event_id` = clave, `action_source`, `event_source_url`, IP, User-Agent, `fbp`/`fbc` de las cookies; sin email/teléfono; token en el cuerpo y no en la URL;
- cookies `_fbp`/`_fbc` ausentes o mal formadas e IP `unknown` → se omiten;
- `test_event_code` solo con código válido; `em`/`ph` hasheados solo con `META_CAPI_SEND_HASHED_PII=true`;
- no se envía sin consentimiento de Marketing (`m0`, ausente, otra versión, basura), en `duplicate-done`/`duplicate-pending`, en modo simulado, ni sin token / ID de pixel;
- timeout (servidor que nunca responde), error 4xx y redirección: `run()` resuelve, se registra sin el token ni el mensaje de Meta, y la redirección no se sigue;
- `POST /api/quote` con cookies de consentimiento sigue respondiendo `200` y deduplica.
