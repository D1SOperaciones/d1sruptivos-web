# Backend del formulario `/cotizar`

Cómo funciona el envío del formulario de cotización, qué cuentas hay que crear, qué variables cargar en Vercel y cómo probarlo con envíos reales.

## Lo importante en 5 líneas

- El formulario (`web/src/app/cotizar/QuoteForm.tsx`) hace `POST /api/quote` con JSON. El endpoint vive en `web/src/app/api/quote/route.ts`.
- Validación: un solo schema de Zod (`web/src/lib/quote-schema.ts`) lo usan el navegador (mensajes inmediatos) y el servidor (el filtro real).
- Cada cotización genera **un correo interno** al equipo (con `Reply-To` del prospecto), **un lead en GoHighLevel** (Inbound Webhook) y **un correo de confirmación** al prospecto.
- Sin llaves (local o Preview) no se envía nada: el servidor registra un resumen en consola y responde `{ ok: true, simulated: true }`. **En producción, sin llaves, responde 503** y nunca finge haber enviado.
- Pendiente humano: cuenta de Resend + dominio verificado, buzón interno (`QUOTE_TO_EMAIL`), workflow de GHL, SLA de respuesta del correo de confirmación.

---

## 1. Flujo de una cotización

1. El navegador valida con el schema. Si hay errores, no llama al servidor.
2. Genera una clave de idempotencia (UUID v4) **una vez por formulario** y la reutiliza en cada reintento.
3. `POST /api/quote` con `Content-Type: application/json`. El servidor:
   1. Exige `application/json` (415) y mismo origen si viene `Origin` (403).
   2. Rate limit: 5 peticiones por hora por IP (429 con `Retry-After`).
   3. Lee como máximo 16 KB (413) y exige JSON válido (400).
   4. Valida con el mismo schema, en modo estricto: claves desconocidas → 400; errores por campo → 400 con `fieldErrors` en español.
   5. Honeypot lleno o envío en menos de 3 s desde que cargó el formulario → 400 genérico (sin enviar nada).
   6. Revisa la configuración. Producción sin correo o sin Turnstile → 503.
   7. Verifica el token de Turnstile con Cloudflare (400 si es inválido/vacío; 503 si Cloudflare no responde).
   8. "Reclama" la clave de idempotencia (ver sección 5).
   6. Envía **en paralelo** el correo interno y el lead a GHL (timeout de 5 s). El lead se da por capturado si **al menos uno** de los dos canales reales funcionó. Si fallan ambos → 502 y el usuario puede reintentar.
   7. Programa el correo de confirmación con `after()` de Next.js: se envía después de responder y, si falla, solo se registra (el lead ya está capturado).
4. La UI muestra: `Enviando...` (botón deshabilitado) → éxito, o un aviso de error con el botón `Reintentar envío`.

### ¿Por qué Route Handler y no Server Action?

- Necesitamos **códigos HTTP reales** (400, 413, 415, 429, 502, 503) para la UI, los tests (`page.route("**/api/quote")` y Playwright `request`) y para probar con `curl`. Una Server Action siempre responde 200 con un payload RSC y se invoca por un ID interno cifrado: no hay URL estable para probarla ni para que `security-engineer` la audite con herramientas estándar.
- El Route Handler no tiene el límite de 1 MB ni la verificación de `Origin` que Next aplica a las Server Actions, así que **los implementamos a mano**: límite de 16 KB leyendo el stream y comparación `Origin`/`Host` (además, exigir `application/json` obliga a un preflight CORS en peticiones cross-site).

### Respuestas del endpoint

| Código | `error` | Cuándo |
| --- | --- | --- |
| 200 | (`ok: true`) | Lead capturado. `simulated: true` en modo sin llaves; `duplicate: true` si la clave ya se procesó. |
| 400 | `validation_failed` / `invalid_request` | Schema inválido, JSON roto, claves extra, UTF-8 inválido, honeypot lleno, envío demasiado rápido. |
| 400 | `verification_failed` | Token de Turnstile vacío, inválido, vencido o reutilizado. |
| 429 | `rate_limited` | Más de 5 peticiones en una hora desde la misma IP. |
| 403 | `forbidden_origin` | `Origin` de otro dominio. |
| 405 | — | Cualquier método que no sea `POST`. |
| 409 | `in_progress` | Otra petición con la misma clave aún se está procesando. |
| 413 | `payload_too_large` | Cuerpo > 16 KB. |
| 415 | `unsupported_media_type` | No es `application/json`. |
| 502 | `delivery_failed` | Fallaron el correo interno y el CRM. |
| 503 | `service_unavailable` | Producción sin configuración de correo o de Turnstile; Cloudflare no responde. |

Los mensajes al cliente son genéricos; los detalles del proveedor solo van al log del servidor.

---

## 2. Resend (correo)

**Pendiente humano: Armando.**

1. Crear cuenta en <https://resend.com> con el correo de operaciones.
2. **Domains → Add Domain**. Seguir la sección 3.1 de [`docs/correo-spf-dkim-dmarc.md`](./correo-spf-dkim-dmarc.md) (registros MX/TXT en `send` y DKIM en `resend._domainkey` en Namecheap). Esperar a que quede **Verified**.
3. **API Keys → Create API Key**: nombre `web-produccion`, permiso **Sending access**, dominio: el verificado. Copiar la llave (solo se muestra una vez) directo a Vercel; no pegarla en chats ni documentos.
4. Definir:
   - `QUOTE_FROM_EMAIL`: remitente del dominio verificado, p. ej. `D1SRUPTIVOS <hola@send.d1sruptivos.com>` (o el que se decida en la guía de SPF/DKIM).
   - `QUOTE_TO_EMAIL`: buzón del equipo que recibe las cotizaciones (**aún no definido**). Se aceptan varios separados por coma.
5. Los correos se generan con React Email (`web/src/emails/`):
   - `QuoteInternalEmail.tsx`: todos los datos, asunto `Nueva cotización: <empresa> (<nombre>)`, `Reply-To` = prospecto (responder al correo le escribe directo).
   - `QuoteConfirmationEmail.tsx`: "Recibimos tu solicitud…". **No repite el mensaje ni la empresa** del prospecto (evita que el formulario se use para mandar contenido arbitrario a terceros desde nuestro dominio). Su `Reply-To` es el primer buzón de `QUOTE_TO_EMAIL`.
   - El plazo de respuesta está como `[PENDIENTE: SLA de respuesta]` en `QuoteConfirmationEmail.tsx` (`QUOTE_RESPONSE_SLA`). **Armando debe definirlo antes del lanzamiento**; `npm run scan:placeholders` lo marca como BLOCKER.
6. Ambos envíos usan la idempotencia nativa de Resend (`quote-internal/<uuid>`, `quote-confirmation/<uuid>`, ventana de 24 h): aunque un reintento llegue a otra instancia del servidor, Resend no duplica el correo.

---

## 3. GoHighLevel (CRM) vía Inbound Webhook

**Pendiente humano: Armando (o quien administre GHL).**

1. En la subcuenta de GHL: **Automation → Workflows → Create Workflow → Start from scratch**.
2. Trigger: **Inbound Webhook**. GHL muestra una URL (`https://services.leadconnectorhq.com/hooks/...`). Esa URL es `GHL_WEBHOOK_URL`. Trátala como **secreto**: quien la tenga puede crear contactos.
3. Para que GHL "aprenda" los campos, haz un envío de prueba (sección 6, prueba 2) con la URL ya cargada en un entorno de prueba, o usa el botón de muestra de GHL pegando el JSON de abajo. Luego pulsa **Fetch sample requests** y selecciona la petición.
4. Acción **Create/Update Contact** y mapea:

   | Campo de GHL | Clave del JSON |
   | --- | --- |
   | First Name | `first_name` |
   | Last Name | `last_name` |
   | Email | `email` |
   | Phone | `phone` |
   | Company Name | `company_name` |
   | Source | `source` |
   | Campo personalizado "Servicios" (texto) | `services` |
   | Campo personalizado "Presupuesto" (texto) | `budget` |
   | Campo personalizado "Mensaje" (texto largo) | `message` |
   | Campo personalizado "Referencia web" (texto) | `reference` |

   Recomendado después: **Add Tag** `web-cotizar`, crear **Opportunity** en el pipeline de ventas y una notificación interna.
5. Guardar y **Publish** el workflow.

### Payload que envía el sitio (JSON plano)

```json
{
  "source": "website_cotizar",
  "submitted_at": "2026-09-30T18:00:00.000Z",
  "reference": "3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e",
  "first_name": "Nombre",
  "last_name": "Apellido",
  "full_name": "Nombre Apellido",
  "company_name": "Empresa",
  "email": "prospecto@example.com",
  "phone": "+52 33 0000 0000",
  "services": "Desarrollo web, Branding e identidad visual",
  "budget": "$15,000 - $35,000 MXN",
  "message": "Texto libre del prospecto (puede tener saltos de línea).",
  "page_url": "https://www.d1sruptivos.com/cotizar"
}
```

- `reference` es la misma clave de idempotencia que aparece al pie del correo interno: sirve para cruzar un lead entre correo, CRM y logs.
- `budget` puede venir vacío (`""`) porque es opcional.
- Si GHL falla o tarda más de 5 s, **el lead no se pierde**: el correo interno sale igual y el log de Vercel registra `[quote] CRM webhook failed` con la referencia y un resumen enmascarado. Ese lead se captura a mano en GHL desde el correo.

---

## 4. Variables en Vercel

Project → Settings → Environment Variables (detalle completo en `web/.env.example`):

| Variable | Secreta | Production | Preview | Quién |
| --- | --- | --- | --- | --- |
| `RESEND_API_KEY` | Sí | Obligatoria | Opcional (envía correos reales) | Armando |
| `QUOTE_FROM_EMAIL` | No | Obligatoria | Si hay `RESEND_API_KEY` | Armando |
| `QUOTE_TO_EMAIL` | No | Obligatoria | Si hay `RESEND_API_KEY` | Armando |
| `GHL_WEBHOOK_URL` | Sí | Muy recomendada | No (crearía contactos reales) | Armando |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | No (pública) | Obligatoria | No (usa la de prueba) | Armando |
| `TURNSTILE_SECRET_KEY` | Sí | Obligatoria | No (usa la de prueba) | Armando |
| `UPSTASH_REDIS_REST_URL` | No | Muy recomendada | Opcional | Armando |
| `UPSTASH_REDIS_REST_TOKEN` | Sí | Muy recomendada | Opcional | Armando |

Ninguna lleva `NEXT_PUBLIC_`. Después de cargarlas hay que **redeploy** para que la función las tome.

Comportamiento por entorno:

- **Production** (`VERCEL_ENV=production`): sin las 3 de correo o sin `TURNSTILE_SECRET_KEY` real → 503 + log `[quote] MISCONFIGURED`. Sin `GHL_WEBHOOK_URL` → los correos salen, pero cada envío registra un error `CRM disabled in production`. Sin Upstash → funciona con límite en memoria y cada envío registra un error.
- **Preview / local**: lo que falte se simula y la respuesta lleva `simulated: true` (la UI muestra una nota de "modo de prueba").

---

## 5. Idempotencia (sin base de datos)

- El navegador genera un UUID v4 por formulario y lo reutiliza en cada reintento (doble clic, reintento tras error, red lenta).
- El servidor guarda el estado de cada clave en Upstash Redis si está configurado (`SET NX`, compartido entre instancias) o, si no, en memoria, con TTL de 24 h: `pending` mientras procesa, `done` al terminar. Si llega otra vez una clave `done` responde 200 `duplicate: true` sin enviar nada; si está `pending` responde 409; si el envío falló, la libera para permitir el reintento.
- Límite sin Upstash: la memoria es por instancia de la función de Vercel (best effort). La segunda red de seguridad es la idempotencia de Resend (24 h, global), que evita correos duplicados aunque el reintento caiga en otra instancia. El webhook de GHL no tiene idempotencia propia: en el peor caso (reintento en otra instancia tras una respuesta perdida) GHL recibiría el mismo `reference` dos veces; el workflow de "Create/Update Contact" deduplica por email/teléfono.

---

## 5b. Antispam

| Capa | Dónde | Qué hace | Si falta la cuenta |
| --- | --- | --- | --- |
| Cloudflare Turnstile | `cotizar/TurnstileWidget.tsx` + `lib/quote/turnstile.ts` | Widget "Managed" (oscuro, en español, `action=quote`). El script solo se carga en `/cotizar`. El servidor valida el token con `siteverify` (timeout 5 s), exige `action=quote` exacta (un token sin `action` o de otra se rechaza; solo se omite con la clave de prueba, que no devuelve `action`), en producción exige `hostname` = `www.d1sruptivos.com` o `d1sruptivos.com`, y los tokens son de un solo uso (la UI pide uno nuevo tras cada error). | Local/Preview sin proveedores: claves de prueba oficiales de Cloudflare (siempre pasan; el widget muestra "Solo para pruebas"). Producción: **falla cerrado** (503). Cualquier deploy de Vercel (p. ej. Preview) con Resend o GHL configurados y sin secreto real: también 503 (si no, la URL de preview sería un relay abierto). |
| Honeypot | Campo `website` en `QuoteForm.tsx` | Fuera de pantalla, `aria-hidden`, `tabIndex=-1`, `autocomplete=off`. Si llega con texto → 400 genérico. | — |
| Tiempo mínimo | `elapsedMs` (medido en el navegador) | Menos de 3 s desde que cargó el formulario → 400 genérico. Es una señal débil (falsificable por un bot que haga POST directo); el filtro fuerte es Turnstile. | — |
| Rate limit | `lib/quote/rate-limit.ts` | 5 peticiones/hora por IP (ventana deslizante). La IP se guarda como hash SHA-256 truncado. 429 + `Retry-After`; la UI muestra un mensaje amable. | Sin Upstash: limitador en memoria por instancia. En producción sigue funcionando y registra un error en cada envío. Si Upstash falla o tarda > 2 s: **falla abierto** (permite) y registra error. |
| Límite por destinatario | `lib/quote/confirmation-limit.ts` | Máximo 2 correos de confirmación por dirección (hash) cada 24 h, para que nadie use el formulario para bombardear un buzón ajeno. El lead se entrega igual; solo se omite la confirmación. | Sin Upstash: en memoria por instancia. Si Upstash falla: **falla cerrado** (no manda la confirmación). |
| Contenido de la confirmación | `lib/quote/email.ts` (`firstNameOf`) | Solo incluye el primer nombre si parece un nombre (letras, apóstrofo, guion, inicial con punto; ≤ 24 caracteres). Si trae dígitos, `/`, `@`, `:`, `www` o algo tipo `dominio.com`, el saludo es genérico ("¡Gracias!"). Nunca incluye mensaje ni empresa. | — |
| Tiempos máximos | `lib/quote/redis.ts`, `route.ts` | Upstash: 1.5 s por comando y 1 reintento. La función completa (incluido `after()`) tiene `maxDuration = 30` s, porque el SDK de Resend no tiene timeout propio. | — |

**Decisión fail-closed / fail-open** (para revisión de `security-engineer`):

- Sin Turnstile en producción → **cerrado** (503). Sin él, el endpoint sería un relay abierto que manda correos de confirmación desde nuestro dominio a cualquier dirección.
- Sin Upstash en producción → **abierto con error ruidoso**. Turnstile ya bloquea a los bots; bloquear a todos los prospectos porque falta Redis costaría leads reales por una ganancia marginal. El limitador en memoria sigue limitando ráfagas que caen en la misma instancia.

### Crear Turnstile (Pendiente humano)

1. Cloudflare Dashboard (la cuenta no necesita tener el DNS en Cloudflare) → **Turnstile → Add widget**.
2. Nombre `d1sruptivos-cotizar`; hostnames `www.d1sruptivos.com` y `d1sruptivos.com`; modo **Managed**; pre-clearance: No.
3. Copiar **Site Key** → `NEXT_PUBLIC_TURNSTILE_SITE_KEY` y **Secret Key** → `TURNSTILE_SECRET_KEY` (solo Production) y redeploy.
4. Si se agrega una CSP en el futuro: permitir `https://challenges.cloudflare.com` en `script-src` y `frame-src`.

### Crear Upstash (Pendiente humano)

1. <https://console.upstash.com> → **Create Database** (Redis), región `us-east-1` (cerca de las funciones de Vercel), plan gratuito.
2. En la pestaña **REST API** copiar `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` a Vercel (Production) y redeploy.
3. Las claves usan el prefijo `d1s:quote:` (`rl` para el rate limit, `rc` para el límite de confirmaciones por destinatario, `idem` para la idempotencia).

---

## 6. Cómo probar los 3 envíos reales (criterio de la tarjeta)

Requisitos: dominio verificado en Resend y las 4 variables cargadas en **Production**, workflow de GHL publicado.

1. Abrir `https://www.d1sruptivos.com/cotizar` en una ventana privada y enviar el formulario con un correo propio accesible (no `example.com`) y en el mensaje `PRUEBA - borrar`.
2. Verificar:
   - **Correo interno** en `QUOTE_TO_EMAIL`: llega con todos los datos; al darle "Responder" el destinatario es el correo del prospecto. Revisar que no cayó en spam.
   - **CRM**: en GHL → Contacts aparece el contacto con los campos mapeados; en el workflow, **Execution Logs** muestra la ejecución.
   - **Confirmación** en el correo de prueba: llega "Recibimos tu solicitud de cotización · D1SRUPTIVOS".
3. Revisar en Vercel → Logs que la petición registró `[quote] quote delivered { email: true, crm: true }` y ningún error.
4. En Resend → Emails deben verse los dos envíos con estado **Delivered**.
5. Borrar el contacto de prueba en GHL.

Prueba local sin llaves (no envía nada):

```bash
cd web
npm run build && npm run start -- -p 3300
curl -s -X POST http://localhost:3300/api/quote -H "Content-Type: application/json" \
  -d '{"name":"Prueba","company":"QA","email":"qa@example.com","phone":"+52 81 0000 0000","services":["Desarrollo web"],"budget":"","message":"Hola","idempotencyKey":"3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX","website":"","elapsedMs":9000}'
# -> {"ok":true,"simulated":true}
# (con "website":"spam" -> 400; sin turnstileToken -> 400; la 6.a petición en una hora -> 429)
```

Tests automáticos: `npm run test:e2e` (incluye `e2e/quote-form.spec.ts` con el endpoint mockeado y `e2e/quote-api.spec.ts` contra el endpoint real en modo sin llaves). **No tengas llaves reales en `web/.env.local` al correr los tests.**

---

## 7. Logs: qué queda registrado

Prefijo `[quote]`. Nunca se registra el email, teléfono ni mensaje completos: se usa la referencia (UUID), la inicial del nombre, la empresa, el email enmascarado (`q***@dominio.com`), los últimos 4 dígitos del teléfono, los servicios, el presupuesto y la longitud del mensaje. Los errores de proveedor se registran como `nombre (código HTTP)`, sin cuerpos de respuesta.
