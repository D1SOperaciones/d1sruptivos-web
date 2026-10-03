# Monitoreo de errores y disponibilidad (Sentry + uptime)

Guía para quien tenga las cuentas (Armando). Criterio de la tarjeta:

> Un error de prueba llega a Sentry y una caída simulada dispara alerta al responsable.

| Qué | Herramienta | Plan | Estado |
| --- | --- | --- | --- |
| Errores del navegador, del servidor y del formulario `/cotizar` | Sentry (`@sentry/nextjs` 11) | Developer (gratis): ~5 000 errores/mes, 1 usuario (verifica los límites vigentes) | Código listo. **Pendiente humano:** cuenta + DSN |
| Disponibilidad de `/` y `/cotizar` cada 5 min | UptimeRobot (o Better Stack) | Free: 50 monitores, intervalo 5 min | **Pendiente humano:** cuenta + monitores |
| Quién recibe las alertas | Correo (y Slack opcional) | — | **Pendiente humano:** `[PENDIENTE: responsable de alertas]` |

Tiempo estimado: 30-40 minutos.

---

## 1. Qué hace el código (resumen)

- **Navegador** (`web/src/instrumentation-client.ts` + `web/src/lib/monitoring/client.ts`): si hay `NEXT_PUBLIC_SENTRY_DSN`, carga el SDK **de forma diferida** (un chunk aparte de ~55 KB gzip que no bloquea la carga inicial; el bundle inicial solo crece ~1.5 KB) y reporta errores no capturados y los de `error.tsx` / `global-error.tsx`. Los errores que ocurren antes de que el SDK termine de cargar se encolan y se envían después.
- **Servidor y Edge** (`web/src/instrumentation.ts`): `register()` inicializa Sentry y `onRequestError` reporta errores de Server Components, Route Handlers, Server Actions y Proxy.
- **Formulario** (`web/src/lib/quote/log.ts` → `web/src/lib/quote/report.ts`): todo `logQuote("error", …)` crea un evento en Sentry. Eso cubre:
  - `delivery failed: lead NOT captured (502)`: no se pudo entregar el lead por ningún canal.
  - `MISCONFIGURED: refusing to accept quotes` (503): faltan variables en production/staging.
  - Fallos de canales de entrega (`web/src/lib/quote/deliver.ts`): `GHL API failed`, `GHL webhook failed`, `backup email failed` (SMTP), `lead delivered ONLY by backup email (not in GHL)` (GHL falló y el lead solo está en el correo de respaldo: hay que cargarlo a mano al CRM), `GHL follow-up failed (tags / note)` y `GHL follow-up crashed`.
  - Otros proveedores: `turnstile rejected` con `reason: unavailable` (Cloudflare), `rate limit backend failed, allowing request (fail open)` (Upstash), `meta capi failed` y `meta capi skipped: not configured` (Meta).
  - Avisos de configuración que en production/staging se registran como error en cada envío (`web/src/lib/quote/config.ts`): `GHL API disabled (check: …)`, `GHL webhook disabled (check: …)`, `SMTP backup disabled (check: …)`, `GoHighLevel not configured: leads only reach the backup email`, `SMTP backup not configured: a GoHighLevel outage would lose leads` y `UPSTASH_REDIS_REST_URL/TOKEN missing in a deployed environment: …`.
  - Cada nombre de evento es **un issue** en Sentry (fingerprint `["quote", <evento>]`), con tags `area=quote`, `quote.event` y `quote.key` (la referencia UUID de la solicitud, la misma que aparece en los Runtime Logs de hPanel, en la nota del contacto en GoHighLevel y en el correo de respaldo).
- **Túnel** `/monitoring`: el navegador no habla con `sentry.io`, envía a `https://www.d1sruptivos.com/monitoring?o=…&p=…` y Next.js reenvía al ingest de Sentry. Así no lo bloquean los adblockers y la CSP solo necesita `connect-src 'self'`.
- **Sin DSN:** Sentry no se inicializa; no hay requests, ni chunk del SDK, ni cookies, ni warnings. El build no falla.
- **Source maps:** solo se generan y suben si el build corre con `CI` definida (en Hostinger: variable `CI=1` en hPanel; ver `docs/deploy-hostinger.md`) **y** existen `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` y `SENTRY_PROJECT`. Después de subirlos se borran del output, así que nunca se publican `.map`. El token nunca llega al bundle.
- **Muestreo de rendimiento:** `tracesSampleRate = 0.1` (10 % de cargas/requests). **Sin Session Replay** y sin widget de feedback.

### Privacidad (para el abogado: Aviso de privacidad / cookies)

Sentry de errores es una herramienta **técnica / necesaria** (seguridad y funcionamiento del sitio), no de marketing ni de analítica, por eso **no** depende del banner de consentimiento. Aun así está configurado para no tratar datos personales:

- **No pone cookies** ni usa `localStorage` / `sessionStorage` (verificado por test E2E). No hay Session Replay.
- `dataCollection` restrictivo (en el SDK v11 reemplazó a `sendDefaultPii`; el valor por omisión ahora recopila todo, por eso se configuró explícitamente): sin IP ni datos de usuario (`userInfo: false`), sin cookies, sin cuerpos de request/response (el body de `/cotizar` lleva correo y teléfono), sin query strings, sin variables locales; de los headers solo `user-agent` y `content-type`.
- `beforeSend` / `beforeBreadcrumb` (`web/src/lib/monitoring/sentry.ts`) enmascaran correos y teléfonos en mensajes y quitan query strings de las URLs, como segunda capa. Los breadcrumbs de consola conservan solo el texto, nunca los objetos registrados.
- Los eventos del formulario solo llevan la referencia UUID y banderas técnicas; el resumen enmascarado del lead que sí va a los Runtime Logs de hPanel **no** se envía a Sentry.
- Datos que sí recibe Sentry: mensaje y stack trace del error, URL sin query, navegador/SO (user-agent), entorno (`production`/`staging`), release (commit).
- Proveedor: Functional Software, Inc. (Sentry), EE. UU. Región de datos: se elige al crear la organización (US o EU). Retención del plan gratuito: 30 días.

> `[PENDIENTE: abogado]` Valorar si el Aviso de privacidad menciona a Sentry como encargado (transferencia a EE. UU., datos técnicos del navegador, finalidad: seguridad y corrección de errores) y si la política de cookies lo lista como herramienta técnica sin cookies.

---

## 2. Crear el proyecto en Sentry

1. Crea la cuenta en <https://sentry.io/signup/> con un correo del equipo (no personal). Plan **Developer** (gratis).
2. Organización: `d1sruptivos` (el *slug* aparece en la URL: `sentry.io/organizations/<slug>/`). Región de datos: **US** (o EU si el abogado lo prefiere; no se puede cambiar después).
3. **Projects → Create Project** → plataforma **Next.js** → nombre `d1sruptivos-web` → equipo por defecto → **Create Project**.
4. Ignora el asistente (`npx @sentry/wizard`): el código ya está hecho. Copia solo el **DSN**: **Settings → Projects → d1sruptivos-web → Client Keys (DSN)**. Formato:
   `https://<clave-publica>@o<id-org>.ingest.us.sentry.io/<id-proyecto>`
   El DSN es **público por diseño** (solo permite enviar eventos, no leer datos).
5. Token para source maps: **Settings → Developer Settings → Organization Tokens → Create New Token** → nombre `hostinger-build` → **Create** (scope `org:ci`). Cópialo en ese momento (empieza con `sntrys_`); es **secreto**.
6. Recomendado: **Settings → Projects → d1sruptivos-web → Inbound Filters**: activa *Filter out errors known to be caused by browser extensions* y *web crawlers*.
7. **Settings → Security & Privacy**: deja activados *Data Scrubber* y *Use Default Scrubbers*, y activa *Prevent Storing of IP Addresses*.

## 3. Variables de entorno en Hostinger (hPanel)

hPanel → Websites → cada app Node.js (producción y staging) → **Environment variables** (detalle en `web/.env.example`; tabla completa en `docs/deploy-hostinger.md`, sección 5):

| Variable | Valor | Apps | Secreta |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SENTRY_DSN` | DSN del paso 2.4 | Producción (+ staging si quieres sus errores; quedan con `environment=staging`) | No (público) |
| `SENTRY_AUTH_TOKEN` | Token `sntrys_…` del paso 2.5 | Producción + staging | **Sí** |
| `SENTRY_ORG` | slug de la organización (p. ej. `d1sruptivos`) | Producción + staging | No |
| `SENTRY_PROJECT` | `d1sruptivos-web` | Producción + staging | No |
| `CI` | `1` (activa la subida de source maps; solo junto con las tres anteriores) | Producción + staging | No |

- **No** las pongas en `web/.env.local`, y **nunca** `SENTRY_DISABLE_SERVER` (solo existe para los tests).
- El DSN se lee en build: guardar las variables en hPanel ya redespliega; si no, **Deployments → Redeploy**.
- `environment` sale de `APP_ENV` (`production` / `staging` / `development`; en el navegador, de `NEXT_PUBLIC_APP_ENV`, que se deriva sola de `APP_ENV` al compilar). En Vercel (plan B, `docs/deploy-vercel.md`) sin `APP_ENV` se usa `VERCEL_ENV` (Preview queda como `staging`). Sin entorno declarado es `local`.
- Verifica en el log del build (hPanel → **Deployments** → clic en el deploy): debe aparecer la subida de source maps de `@sentry/nextjs`. Si falta una de las tres variables del token o `CI`, simplemente no se suben (el build no falla).

## 4. Verificar que un error de prueba llega a Sentry

No hay ninguna ruta pública que lance errores en producción. Usa una de estas opciones:

**A. En staging (recomendado).** Con el DSN cargado también en la app de staging:
1. Abre `https://staging.d1sruptivos.com`, abre la consola del navegador (F12) y ejecuta:
   ```js
   setTimeout(() => { throw new Error("Sentry test D1S " + new Date().toISOString()) })
   ```
2. En Sentry → **Issues** (filtro `environment:staging`) aparece el error en menos de 1 minuto. En la pestaña *Network* verás un `POST /monitoring?o=…&p=…` con respuesta 200.

**B. En producción**, igual que A en `https://www.d1sruptivos.com` (queda como issue de `production`; resuélvelo después con **Resolve**).

**C. Error del servidor / formulario.** En la app de **staging**, borra temporalmente `TURNSTILE_SECRET_KEY` en hPanel (guardar redespliega) y envía el formulario `/cotizar` normalmente: el endpoint responde 503 y registra `MISCONFIGURED` (en production/staging sin un secreto real de Turnstile no se aceptan cotizaciones; regla de `web/src/lib/quote/config.ts`, ver `docs/cotizar-backend.md`). Debe aparecer el issue `[quote] MISCONFIGURED: refusing to accept quotes` con los tags `area=quote` y `quote.key`, y el contexto `missing` (solo nombres de variables, nunca valores). Así no se crea ningún contacto en GoHighLevel ni sale correo. Restaura `TURNSTILE_SECRET_KEY` al terminar.

**D. Botón "Verify installation"** del onboarding de Sentry: pide un evento; usa la opción A para generarlo.

Además, los tests automáticos lo cubren sin salir a internet (`web/e2e/monitoring.spec.ts`): con un DSN falso verifican que un error del navegador produce un request a `/monitoring` (interceptado con `page.route`), que no hay cookies ni storage de Sentry, que los eventos del formulario no llevan PII y, con `E2E_SENTRY_DSN=off`, que sin DSN no hay requests:

```bash
cd web
E2E_PORT=3430 npm run test:e2e                     # con DSN falso (por defecto)
E2E_SENTRY_DSN=off E2E_PORT=3431 npx playwright test e2e/monitoring.spec.ts --project=desktop
```

(Usa otro puerto o detén el servidor anterior: Playwright reutiliza un servidor que ya esté corriendo y no recompilaría sin DSN.)

## 5. Reglas de alerta (Sentry → correo del responsable)

Responsable: `[PENDIENTE: responsable de alertas]` (nombre + correo). Invítalo en **Settings → Members** (el plan gratuito permite 1 usuario; si son varios, usa un correo compartido del equipo o el plan Team).

**Alerts → Create Alert → Issues**, proyecto `d1sruptivos-web`:

1. **"Nuevo error en el sitio"**
   - *When:* A new issue is created.
   - *If:* `environment` equals `production`.
   - *Then:* Send a notification to **Member → `[PENDIENTE: responsable de alertas]`** (y a Slack si se conecta la integración, ver abajo).
   - *Action interval:* 1 hour.
2. **"Formulario /cotizar falla"** (más urgente: se pueden estar perdiendo leads)
   - *When:* A new issue is created **OR** The issue is seen more than **1** time in **1 hour**.
   - *If:* The event's tag `area` equals `quote`, y `environment` equals `production`.
   - *Then:* Send a notification to `[PENDIENTE: responsable de alertas]` (+ Slack).
   - *Action interval:* 5 minutes.
   - Cubre 502 (lead no entregado), 503 MISCONFIGURED y caídas de GoHighLevel (API y webhook) / SMTP de respaldo / Turnstile / Upstash / Meta.
3. Opcional, **"Error recurrente"**: *The issue is seen more than 50 times in 1 hour* → mismo destino.

**Slack (opcional):** Settings → Integrations → Slack → Install → elegir el canal (p. ej. `#alertas-web`) y agregarlo como acción en las reglas 1 y 2.

**Qué hacer ante una alerta del formulario:** busca el `quote.key` en hPanel → app de producción → **Runtime Logs** (ver `docs/deploy-hostinger.md`, sección 9).

- `delivery failed: lead NOT captured (502)`: el lead **no** llegó por ningún canal (ni GHL API, ni webhook, ni SMTP). El visitante vio el error y puede reintentar; revisa el estado de GoHighLevel y del buzón SMTP.
- `GHL API failed` seguido de `lead delivered to GHL webhook`: el lead **sí** está en GoHighLevel (entró por el webhook de plan B); revisa el token o los IDs de la API.
- `lead delivered ONLY by backup email (not in GHL)`: el lead está solo en el correo de respaldo (`QUOTE_TO_EMAIL`, asunto `[Respaldo] Nueva cotización: …`). **Cárgalo a mano en el CRM.**
- `backup email failed`: falló el SMTP (revisar `SMTP_*` / contraseña de aplicación). Como el respaldo solo se intenta cuando GHL ya falló, normalmente viene acompañado del 502 de arriba.

## 6. Monitores de disponibilidad (UptimeRobot)

UptimeRobot Free: 50 monitores, intervalo mínimo 5 min, monitores *Keyword*, alertas por correo. **Antes de crear la cuenta, confirma en sus Términos que el plan gratuito admite uso comercial** (en diciembre de 2024 lo restringieron a uso no comercial y, según su centro de ayuda, después lo volvieron a permitir). Si no lo admite, usa el plan Solo de pago o Better Stack (abajo).

1. Crea la cuenta en <https://uptimerobot.com/> con el correo del responsable o uno compartido.
2. **Integrations & Team → Alert contacts**: agrega el correo de `[PENDIENTE: responsable de alertas]` (confírmalo desde el correo de verificación) y, opcional, Slack.
3. **+ New monitor** (dos veces):

   | Campo | Monitor 1: Home | Monitor 2: Cotizar |
   | --- | --- | --- |
   | Monitor type | **Keyword** | **Keyword** |
   | Friendly name | `D1S · Home` | `D1S · /cotizar` |
   | URL | `https://www.d1sruptivos.com/` | `https://www.d1sruptivos.com/cotizar` |
   | Keyword | `las marcas con visión necesitan estrategias` | `Cuéntanos sobre tu marca y lo que necesitas` |
   | Alert when | Keyword **not exists** | Keyword **not exists** |
   | Interval | 5 minutes | 5 minutes |
   | Timeout | 30 s | 30 s |
   | Alert contacts | responsable (+ Slack) | responsable (+ Slack) |

   - Por qué esas palabras clave: "Cotiza tu proyecto" aparece también en el menú de **todas** las páginas (y en la 404), así que no probaría que `/cotizar` cargó bien. Las frases de la tabla solo existen en su página (verificado en el HTML generado). Si cambia el copy, actualiza el monitor.
   - Un keyword monitor también marca caída si la respuesta es 4xx/5xx o hay timeout / error de SSL.
4. Opcional: **Status page** pública (Status pages → New) con ambos monitores.

**Alternativa Better Stack (Uptime):** Monitors → Create monitor → *Alert us when* **"URL doesn't contain keyword"** → mismas URLs y keywords → *Check frequency* 3 min (gratis) → *On-call escalation*: correo del responsable. Free: 10 monitores, alertas por correo y Slack.

Los **Runtime Logs** de hPanel (stdout/stderr del servidor, últimas 5,000 líneas) sirven para investigar, pero Hostinger no manda alertas de caída del sitio: no reemplazan al uptime.

## 7. Simular una caída (prueba de la alerta)

Sin tocar producción:

1. En UptimeRobot, edita el monitor `D1S · /cotizar` y cambia temporalmente la keyword por una que no exista (p. ej. `PRUEBA-CAIDA-D1S`), **o** la URL por `https://www.d1sruptivos.com/cotizar-no-existe` (responde 404).
2. Espera el siguiente chequeo (≤ 5 min; puedes forzarlo con el botón de "refresh"/"test" del monitor). El monitor pasa a **Down** y el responsable debe recibir el correo "Monitor is DOWN".
3. Restaura la keyword/URL original. Llega el correo "Monitor is UP".
4. Registra en la tarjeta de Trello: hora de la caída simulada, hora del correo recibido y quién lo recibió (evidencia del criterio de aceptación).

Para la alerta de Sentry del formulario: usa la opción 4.C en staging (con DSN en staging y la regla 2 sin el filtro `environment`, o con `staging` temporalmente) y confirma que llega el correo.

## 8. Cómo revertir / desactivar

- Pausar Sentry sin cambiar código: borra `NEXT_PUBLIC_SENTRY_DSN` en hPanel (guardar redespliega). El sitio funciona igual (Sentry queda desactivado).
- Dejar de subir source maps: borra `SENTRY_AUTH_TOKEN` (y revoca el token en Sentry).
- Uptime: **Pause** en cada monitor.

## 9. Pendiente humano (checklist)

- [ ] Cuenta de Sentry + proyecto `d1sruptivos-web` + DSN.
- [ ] Token `sntrys_…` (scope `org:ci`) + `SENTRY_ORG` + `SENTRY_PROJECT` + `CI=1` cargados en hPanel (apps de producción y staging).
- [ ] Redeploy y error de prueba visible en Sentry (sección 4).
- [ ] Reglas de alerta 1 y 2 (sección 5) apuntando a `[PENDIENTE: responsable de alertas]`.
- [ ] Cuenta de UptimeRobot (o Better Stack) + 2 monitores (sección 6).
- [ ] Caída simulada con correo recibido (sección 7).
- [ ] Revisión del abogado sobre la mención de Sentry en el Aviso (sección 1, privacidad).
