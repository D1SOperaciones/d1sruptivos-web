# Backend del formulario `/cotizar` (GoHighLevel API v2)

Cómo llega una cotización del sitio a GoHighLevel (GHL), qué hay que configurar en GHL, qué variables cargar en el servidor (Hostinger, hPanel) y cómo probarlo con envíos reales.

## Lo importante en 6 líneas

- El formulario (`web/src/app/cotizar/QuoteForm.tsx`) hace `POST /api/quote` con JSON. La lógica vive en `web/src/lib/quote/handler.ts` (el archivo de ruta solo la reexporta).
- El servidor crea o actualiza el **contacto** y crea la **oportunidad** en GHL por la **API v2** (Private Integration). Si la API falla, intenta el **webhook** de un workflow (plan B). Si GHL falla por completo, manda un **correo de respaldo** al equipo por SMTP.
- La **confirmación al prospecto, el aviso interno, la tarea y el recordatorio los hace el workflow "Lead web" de GHL**, no el servidor.
- Se guardan UTMs, `gclid`/`fbclid`, landing page y referrer (primer contacto de la sesión), sin cookies.
- En local sin llaves no se envía nada (`{ ok: true, simulated: true }`). **En production/staging (`APP_ENV`) sin ningún canal o sin Turnstile real responde 503** y nunca finge haber enviado.
- Pendiente humano: Private Integration + IDs, campos personalizados, pipeline, workflow "Lead web" (con el SLA de respuesta), buzón SMTP de respaldo, variables en hPanel y los 3 envíos de prueba.

---

## 1. Flujo de una cotización

1. El navegador valida con el schema compartido (`web/src/lib/quote-schema.ts`). Si hay errores, no llama al servidor.
2. Genera una clave de idempotencia (UUID v4) **una vez por formulario** y la reutiliza en cada reintento.
3. Adjunta la atribución de primer contacto (`attribution`, ver sección 8).
4. `POST /api/quote`. El servidor, en este orden:
   1. Exige `application/json` (415) y mismo origen si viene `Origin` (403). Se acepta el host de la petición (primer valor de `X-Forwarded-Host` o, sin él, `Host`) **y** el sitio público (`SITE_URL` y su gemelo con/sin `www`), así el formulario sigue funcionando si el proxy de Hostinger reescribe `Host`.
   2. Límite anti-flood: 30 peticiones por hora por IP, cuenten o no como envío (429 con `Retry-After`).
   3. Lee como máximo 16 KB (413) y exige JSON válido (400).
   4. Valida con el mismo schema en modo estricto: claves desconocidas → 400; errores por campo → 400 con `fieldErrors` en español. La atribución es **tolerante**: un valor raro se descarta, nunca rechaza el lead.
   5. Honeypot lleno o envío en menos de 3 s → 400 genérico (sin enviar nada).
   6. Revisa la configuración. Production/staging sin ningún canal o sin Turnstile real → 503.
   7. Verifica el token de Turnstile con Cloudflare (400 si es inválido/vacío; 503 si Cloudflare no responde).
   8. "Reclama" la clave de idempotencia (sección 9). Un duplicado responde aquí y no consume cupo.
   9. Rate limit de envíos: 5 envíos **válidos y nuevos** por hora por IP (429 con `Retry-After`; libera la clave para reintentar después). Los errores de campos, los tokens de Turnstile expirados y los reintentos con la misma clave no gastan este cupo.
   10. Cadena de entrega (sección 2). Si ningún canal tomó el lead → 502 y libera la clave para que el reintento funcione.
   11. Después de responder (`after()`): etiquetas + nota en GHL (solo vía API) y el `Lead` de Meta CAPI (solo con consentimiento de marketing; `docs/meta-pixel-capi.md`).
5. La UI muestra `Enviando...` (botón deshabilitado) → éxito, o un aviso de error con el botón `Reintentar envío`. El aviso de privacidad está junto al botón.

### ¿Por qué Route Handler y no Server Action?

- Necesitamos **códigos HTTP reales** (400, 413, 415, 429, 502, 503) para la UI, los tests y para probar con `curl`. Una Server Action siempre responde 200 con un payload RSC y se invoca por un ID interno: no hay URL estable para auditarla.
- El Route Handler no tiene el límite de 1 MB ni la verificación de `Origin` de las Server Actions, así que **están hechos a mano**: límite de 16 KB leyendo el stream y comparación de `Origin` con el host de la petición y con `SITE_URL`.

### Respuestas del endpoint

| Código | `error` | Cuándo |
| --- | --- | --- |
| 200 | (`ok: true`) | Lead capturado por algún canal. `simulated: true` en local sin canales; `duplicate: true` si la clave ya se procesó. |
| 400 | `validation_failed` / `invalid_request` | Schema inválido, JSON roto, claves extra, UTF-8 inválido, honeypot lleno, envío demasiado rápido. |
| 400 | `verification_failed` | Token de Turnstile vacío, inválido, vencido o reutilizado. |
| 403 | `forbidden_origin` | `Origin` de otro dominio. |
| 405 | — | Cualquier método que no sea `POST`. |
| 409 | `in_progress` | Otra petición con la misma clave aún se está procesando. |
| 413 | `payload_too_large` | Cuerpo > 16 KB. |
| 415 | `unsupported_media_type` | No es `application/json`. |
| 429 | `rate_limited` | Más de 5 peticiones en una hora desde la misma IP. |
| 502 | `delivery_failed` | Fallaron todos los canales configurados (API, webhook y correo). |
| 503 | `service_unavailable` | Production/staging sin canales o sin Turnstile real; Cloudflare no responde. |

Los mensajes al cliente son genéricos; los detalles del proveedor solo van al log del servidor (enmascarados) y a Sentry.

---

## 2. Cadena de entrega y matriz de canales

```
API v2 de GHL ──ok──> listo (contacto + oportunidad; etiquetas y nota después)
   │ falla / no configurada
   v
Webhook de GHL (plan B) ──ok──> listo (el workflow crea contacto + oportunidad)
   │ falla / no configurado
   v
Correo de respaldo (SMTP) ──ok──> listo, pero el lead NO está en GHL: cargarlo a mano
   │ falla / no configurado
   v
502 (el visitante puede reintentar; la clave se libera)
```

Es secuencial a propósito: el webhook solo corre si la API falló (si no, el contacto se crearía dos veces) y el correo solo si GHL falló por completo.

| API (`GHL_PRIVATE_TOKEN` + IDs) | Webhook (`GHL_WEBHOOK_URL`) | SMTP (`SMTP_*`) | Qué pasa |
| --- | --- | --- | --- |
| Sí | — | — | API. Si falla → 502. Se registra error "SMTP backup not configured" en cada envío. |
| Sí | Sí | — | API; si falla → webhook; si falla → 502. |
| Sí | Sí / No | Sí | API; si falla → webhook (si hay); si falla → correo de respaldo (**recomendado en producción**). |
| No | Sí | Sí / No | Webhook (plan B); si falla → correo (si hay) → 502. |
| No | No | Sí | Solo correo ("GHL no está conectado"). Se registra error en cada envío. |
| No | No | No | Production/staging: **503**. Local: simulado (`simulated: true`). |

Un canal con variables incompletas o inválidas se ignora y se registra el **nombre** de la variable que falta (nunca su valor).

---

## 3. GoHighLevel: configuración (Pendiente humano: Armando o el responsable de GHL)

Todo en la **subcuenta** (location) de D1SRUPTIVOS.

### 3.1 Private Integration (token de la API)

1. Subcuenta → **Settings → Private Integrations → Create new Integration**. Si no aparece, la agencia debe habilitarlo (en algunas cuentas está en **Labs**) o darte el permiso.
2. Nombre: `sitio-web-cotizar`. Descripción: "Formulario /cotizar del sitio".
3. **Scopes** (solo estos; mínimo privilegio):

   | Scope | Para qué |
   | --- | --- |
   | `contacts.write` | Upsert de contacto, agregar etiquetas y la nota. |
   | `opportunities.write` | Crear la oportunidad. |
   | `opportunities.readonly` | Buscar una oportunidad abierta reciente del mismo contacto (anti-duplicado). |
   | `locations/customFields.readonly` | Leer los IDs de los campos personalizados por su clave. |

   (En pantalla aparecen como "Edit Contacts", "Edit/View Opportunities" y "View Custom Fields"; el nombre exacto puede variar.)
4. Copiar el token **directo a hPanel** (`GHL_PRIVATE_TOKEN`), sin la palabra `Bearer`. No pegarlo en chats, documentos ni capturas.
5. Rotación: HighLevel recomienda rotarlo cada 90 días (**Rotate**: el token viejo sigue funcionando 7 días). Al rotar, actualizar hPanel y reiniciar la app.

Datos técnicos (de la documentación oficial de HighLevel): base `https://services.leadconnectorhq.com`, encabezados `Authorization: Bearer <token>` y `Version: 2021-07-28`. Límites: 100 peticiones / 10 s y 200,000 / día por subcuenta; cada lead usa de 3 a 6.

### 3.2 IDs: location, pipeline y etapa

- **Location ID** (`GHL_LOCATION_ID`): en **Settings → Business Profile** (campo "Location ID"), o en la URL de la subcuenta: `app.gohighlevel.com/v2/location/<LOCATION_ID>/...`.
- **Pipeline**: Opportunities → Pipelines → crear (o usar) el pipeline de ventas con una etapa de entrada llamada **"Nuevo lead web"** (debe ser la primera).
- **Pipeline ID y Stage ID** (`GHL_PIPELINE_ID`, `GHL_PIPELINE_STAGE_ID`): con el token ya creado, desde una terminal:

  ```bash
  curl -s "https://services.leadconnectorhq.com/opportunities/pipelines?locationId=<LOCATION_ID>" \
    -H "Authorization: Bearer <TOKEN>" -H "Version: 2021-07-28" -H "Accept: application/json"
  ```

  La respuesta lista cada pipeline con su `id` y sus `stages` (`id`, `name`). Copiar el `id` del pipeline y el `id` de la etapa "Nuevo lead web". (Este `curl` requiere temporalmente el scope `opportunities.readonly`, que ya está en la lista.)

### 3.3 Campos personalizados del contacto

Settings → **Custom Fields** → Add Field → modelo **Contact**. El sitio los busca por su **clave única** (`{{ contact.<clave> }}`), así que **no hace falta copiar IDs**. Crear con el nombre exacto de la columna "Nombre al crear" (sin acentos, para que la clave salga igual); después puedes cambiar la etiqueta visible si quieres, la clave no cambia. Verifica la clave en la lista de campos.

| Nombre al crear | Clave esperada | Tipo | Obligatorio |
| --- | --- | --- | --- |
| Servicio de interes | `contact.servicio_de_interes` | Texto de una línea (o Checkbox con las mismas opciones que el formulario) | Sí |
| Presupuesto | `contact.presupuesto` | Texto de una línea | Sí |
| Mensaje | `contact.mensaje` | Texto multilínea | Sí |
| utm_source | `contact.utm_source` | Texto de una línea | Recomendado |
| utm_medium | `contact.utm_medium` | Texto de una línea | Recomendado |
| utm_campaign | `contact.utm_campaign` | Texto de una línea | Recomendado |
| utm_term | `contact.utm_term` | Texto de una línea | Opcional |
| utm_content | `contact.utm_content` | Texto de una línea | Opcional |
| gclid | `contact.gclid` | Texto de una línea | Opcional |
| fbclid | `contact.fbclid` | Texto de una línea | Opcional |
| Landing page | `contact.landing_page` | Texto de una línea | Recomendado |
| Referrer | `contact.referrer` | Texto de una línea | Recomendado |

- Si un campo no existe, el sitio lo omite y registra un aviso `GHL custom fields missing` con las claves (nunca valores). **El dato no se pierde**: cada envío deja también una **nota** en el contacto con la solicitud completa (servicios, presupuesto, mensaje, UTMs, landing, referrer, referencia).
- Por qué por clave y no por ID en variables de entorno: serían 12 variables más que mantener a mano; con la clave basta crear el campo con el nombre correcto. El sitio pide la lista una vez y la guarda 10 minutos por instancia. Costo: el scope `locations/customFields.readonly` y una llamada extra en frío.
- Los campos del contacto guardan **el último** envío; el historial queda en las notas.
- El presupuesto se guarda **solo como texto** en `presupuesto`. La oportunidad **no** lleva monto (`monetaryValue`): el rango no es un valor de venta.

### 3.4 Duplicados

- **Contactos**: el upsert de la API respeta **Settings → Business Profile → "Allow Duplicate Contact"**. Recomendado: **desactivado** (GHL busca por email y teléfono y actualiza el existente). Si se activa, configurar la prioridad **Email → Teléfono**.
- **Oportunidades**: si el contacto ya existe y tiene una oportunidad **abierta en este pipeline creada hace menos de 24 h**, el sitio la reutiliza (no crea otra) y solo agrega la nota. Si es más vieja, crea una nueva. Si en la subcuenta **no** se permiten oportunidades duplicadas (Settings → Opportunities → "Allow duplicate opportunities"), GHL responde 400 "duplicate opportunity" cuando el contacto ya tiene una abierta en el pipeline (aunque sea vieja, o tan reciente que la búsqueda de GHL todavía no la indexa). En ese caso el sitio vuelve a buscar (hasta 3 veces, sin límite de antigüedad) y **reutiliza** esa oportunidad abierta, agrega la nota y registra un aviso. Solo si no la encuentra pasa al webhook / correo de respaldo.
- **Cliente que regresa** (oportunidad reutilizada tras ese 400 con **más de 24 h**, o sin fecha válida): como no se crea ni se mueve ninguna oportunidad, "Lead web" no corre. Para que ventas se entere, después de la nota el sitio **quita y vuelve a poner** la etiqueta `cotizar-recurrente` (así "Contact Tag Added" se dispara aunque la etiqueta hubiera quedado puesta) y lo atiende el workflow **"Lead web recurrente"** (3.6, paso 8). La oportunidad **no** se mueve de etapa (no se altera el estado de ventas). Si poner la etiqueta falla, se registra como error (Sentry): "the team may not be alerted".
- **Doble envío** (doble clic, reintento): la clave de idempotencia lo frena antes de llegar a GHL (sección 9).

### 3.5 Etiquetas

El sitio agrega (sin borrar las existentes) `web`, `cotizar` y `utm:<fuente>` si hay `utm_source` (en minúsculas, sin acentos, solo `a-z 0-9 . _ -`, máx. 40; p. ej. `utm:google-ads`). Solo para un cliente que regresa (3.4): `cotizar-recurrente`, que se quita y se vuelve a poner en cada solicitud.

### 3.6 Workflow "Lead web" (confirmación, aviso, tarea, recordatorio)

Automation → Workflows → Create Workflow → Start from scratch. Nombre **"Lead web"**.

1. **Trigger: Opportunity Created** (o "Pipeline Stage Changed"), filtros: Pipeline = el de ventas, Stage = **Nuevo lead web**. Así corre una vez por oportunidad nueva, venga de la API o del webhook (plan B). Una oportunidad reutilizada (doble envío en < 24 h) **no** lo dispara.
2. **Settings del workflow**: Allow re-entry = **Sí** (un cliente que regresa días después debe recibir atención), pero con la protección anti-reenvío del paso 3.
3. **Confirmación al prospecto con protección anti-reenvío** (obligatoria; los 7 controles exactos están en la sección 6.1 "Para revisión de seguridad"; recomendado: ponerla en un workflow propio "Confirmación cotización" con el mismo trigger, para poder apagarla sola):
   - If/Else: el contacto **tiene** la etiqueta `confirmacion-cotizar-24h` → no enviar (ir al paso 4).
   - Si no: **Add Tag** `confirmacion-cotizar-24h` y **después** **Send Email** al contacto (la etiqueta primero).
   - Workflow aparte **"Quitar tag confirmación"**: trigger Contact Tag Added = `confirmacion-cotizar-24h` → **Wait** 24 horas → **Remove Tag** `confirmacion-cotizar-24h`.
   - Resultado: máximo **1 confirmación por contacto cada 24 h**, aunque alguien envíe el formulario muchas veces con el correo de otra persona.
   - Texto sugerido (borrador, no legal): asunto "Recibimos tu solicitud de cotización · D1SRUPTIVOS"; cuerpo: "¡Gracias! Recibimos tu solicitud. Te contactaremos en `[PENDIENTE: SLA de respuesta]` para platicar sobre tu proyecto." **Armando define el SLA.**
   - **No** incluir en el correo el mensaje, la empresa ni el nombre que escribió el prospecto (un atacante podría poner un enlace ahí y usar el formulario para mandar spam a terceros desde nuestro dominio). Usar un saludo genérico ("¡Gracias!").
   - Remitente: un buzón del dominio verificado en GHL (Settings → Email Services / LC Email, con SPF/DKIM según `docs/correo-spf-dkim-dmarc.md`).
4. **Aviso interno**: **Internal Notification** → Email (y opcionalmente SMS/WhatsApp) al equipo con `{{contact.name}}`, `{{contact.email}}`, `{{contact.phone}}`, `{{contact.company_name}}`, `{{contact.servicio_de_interes}}`, `{{contact.presupuesto}}`, `{{contact.mensaje}}` y el enlace a la oportunidad.
5. **Tarea**: **Add Task** "Contactar lead web: {{contact.company_name}}", asignada al responsable de ventas, vencimiento **[PENDIENTE: SLA de respuesta]** (p. ej. 1 día hábil).
6. **Recordatorio**: **Wait** [mismo SLA] → If/Else: la oportunidad sigue en la etapa "Nuevo lead web" → **Internal Notification** "Lead web sin atender: {{contact.company_name}}".
7. **Save** y **Publish**.
8. **Workflow aparte "Lead web recurrente"** (cliente que regresa con una oportunidad abierta de más de 24 h; ver 3.4):
   - **Trigger: Contact Tag Added** = `cotizar-recurrente`. Allow re-entry = **Sí**.
   - **Internal Notification** → Email al equipo: asunto "Lead web RECURRENTE: {{contact.company_name}}", con los mismos datos del paso 4 y el aviso "Ya tenía una oportunidad abierta; la nueva solicitud está en las notas del contacto".
   - **Add Task** "Contactar lead web recurrente: {{contact.company_name}}", mismo responsable y vencimiento [PENDIENTE: SLA de respuesta].
   - **Remove Tag** `cotizar-recurrente` al final (el sitio también la quita antes de ponerla, así que no es crítico).
   - **No** enviar confirmación al prospecto desde aquí: si se quiere, reutilizar la protección anti-reenvío del paso 3.

### 3.7 Plan B: webhook de entrada

Solo hace falta si se quiere un segundo camino a GHL (recomendado) o mientras la API no esté lista.

1. Nuevo workflow **"Lead web (webhook)"**. Trigger **Inbound Webhook**. GHL muestra una URL `https://services.leadconnectorhq.com/hooks/...`: es `GHL_WEBHOOK_URL`. **Es un secreto** (quien la tenga puede crear contactos).
2. Para que GHL "aprenda" los campos, pega el JSON de abajo como muestra (o haz un envío de prueba desde staging) y usa **Fetch sample requests**.
3. Acción **Create/Update Contact**: First Name ← `first_name`, Last Name ← `last_name`, Email ← `email`, Phone ← `phone`, Company Name ← `company_name`, Source ← `source`, y los campos personalizados de 3.3 ← `services`, `budget`, `message`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `gclid`, `fbclid`, `landing_page`, `referrer`.
4. **Add Tag**: `web`, `cotizar` (y, si quieres, un tag con `utm_source`).
5. **Create/Update Opportunity**: pipeline de ventas, etapa **Nuevo lead web**, nombre `Web · {{inboundWebhookRequest.company_name}}`. Esto dispara "Lead web" (si en tu cuenta no lo dispara, copia aquí los pasos 3 a 6 de 3.6).
6. **Publish**.

Payload (JSON plano) que envía el sitio:

```json
{
  "source": "website_cotizar",
  "submitted_at": "2026-10-01T18:00:00.000Z",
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
  "page_url": "https://www.d1sruptivos.com/cotizar",
  "tags": "web, cotizar, utm:google",
  "utm_source": "google",
  "utm_medium": "cpc",
  "utm_campaign": "lanzamiento",
  "utm_term": "",
  "utm_content": "",
  "gclid": "",
  "fbclid": "",
  "landing_page": "https://www.d1sruptivos.com/",
  "referrer": "https://www.google.com"
}
```

`reference` es la clave de idempotencia: aparece en la nota de GHL, en el correo de respaldo y en los logs, y sirve para cruzar un lead entre los tres. Los campos vacíos llegan como `""`.

### 3.8 Opcional (no implementado): calendario en la página de gracias

Cómo se haría: en GHL, Calendars → crear un calendario de "Llamada de descubrimiento" → **Share / Embed** → copiar la URL del widget. En `QuoteForm.tsx`, en el panel de éxito, mostrar un botón "Agenda una llamada" que abra esa URL (lo más simple y sin cookies de terceros en nuestra página) o un `<iframe>` con el widget. El iframe requiere: agregar el dominio del widget a `frame-src` en la CSP (`web/src/lib/security-headers.ts`, de infra), revisar si el widget pone cookies (consentimiento) y prellenar nombre/email solo por parámetros que GHL documente. Decisión de Armando.

---

## 4. Correo de respaldo (SMTP)

Solo sale si GHL no tomó el lead (o si GHL no está configurado). Lo recibe el equipo con todos los datos, un aviso amarillo "Respaldo: cárgalo a mano en el CRM", el origen (UTMs) y `Reply-To` = prospecto. Asunto: `[Respaldo] Nueva cotización: <empresa> (<nombre>)`.

Se usa SMTP genérico (`nodemailer`) porque hoy el dominio usa **Google Workspace** y el plan de Hostinger incluye buzones: el mismo código sirve para los dos, solo cambian las variables.

**Opción A: Google Workspace (hoy)**

1. Crear (o elegir) un buzón, p. ej. `avisos@d1sruptivos.com`. Activarle la **verificación en dos pasos**.
2. Cuenta de Google → Seguridad → **Contraseñas de aplicaciones** → crear "sitio-web". Si no aparece, el administrador de Workspace debe permitirlas (o usar el relay SMTP de Workspace).
3. Variables: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=avisos@d1sruptivos.com`, `SMTP_PASS=<contraseña de aplicación>`, `QUOTE_FALLBACK_FROM=D1SRUPTIVOS Web <avisos@d1sruptivos.com>`.

**Opción B: buzón de Hostinger**

1. hPanel → Emails → crear `avisos@d1sruptivos.com` (solo si el MX del dominio apunta a Hostinger; si el correo sigue en Google, usar la opción A).
2. Variables: `SMTP_HOST=smtp.hostinger.com`, `SMTP_PORT=465`, `SMTP_SECURE=true`, `SMTP_USER=avisos@d1sruptivos.com`, `SMTP_PASS=<contraseña del buzón>`, `QUOTE_FALLBACK_FROM=D1SRUPTIVOS Web <avisos@d1sruptivos.com>`.

En ambos casos: `QUOTE_TO_EMAIL` = buzón(es) del equipo, separados por coma (máx. 10). `QUOTE_FALLBACK_FROM` debe ser **el mismo buzón** de `SMTP_USER` (o un alias autorizado), si no el proveedor reescribe el remitente o falla SPF/DKIM. Con `SMTP_PORT=587` y `SMTP_SECURE=false` el servidor **exige STARTTLS** en production/staging (nunca manda la contraseña en claro). Tiempos: 5 s para conectar, 9 s máximo por envío.

---

## 5. Variables en el servidor (hPanel de Hostinger)

hPanel → Websites → (sitio) → **Node.js** (o "Environment variables" de la app). Detalle completo en `web/.env.example`. Después de cambiarlas, **reiniciar la app**; las marcadas "build" requieren **volver a compilar** (la página `/cotizar` es estática).

| Variable | Secreta | Production | Staging | Quién |
| --- | --- | --- | --- | --- |
| `APP_ENV` | No | `production` (runtime **y build**) | `staging` | infra / Armando |
| `GHL_PRIVATE_TOKEN` | **Sí** | Obligatoria* | Opcional (crea contactos reales) | Armando |
| `GHL_LOCATION_ID` | No | Con el token | Con el token | Armando |
| `GHL_PIPELINE_ID` | No | Con el token | Con el token | Armando |
| `GHL_PIPELINE_STAGE_ID` | No | Con el token | Con el token | Armando |
| `GHL_WEBHOOK_URL` | **Sí** | Recomendada (plan B) | Opcional | Armando |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | No | Recomendadas (respaldo) | Opcional | Armando |
| `SMTP_USER` | No | Con `SMTP_HOST` | Opcional | Armando |
| `SMTP_PASS` | **Sí** | Con `SMTP_HOST` | Opcional | Armando |
| `QUOTE_FALLBACK_FROM` | No | Con `SMTP_HOST` | Opcional | Armando |
| `QUOTE_TO_EMAIL` | No | Con `SMTP_HOST` | Opcional | Armando |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | No (pública, **build**) | Obligatoria | Real (no la de prueba) | Armando |
| `TURNSTILE_SECRET_KEY` | **Sí** | Obligatoria | Obligatoria (real) | Armando |
| `UPSTASH_REDIS_REST_URL` | No | Muy recomendada | Opcional | Armando |
| `UPSTASH_REDIS_REST_TOKEN` | **Sí** | Muy recomendada | Opcional | Armando |

\* "Obligatoria" en la práctica: técnicamente basta **un** canal (API, webhook o SMTP), pero el criterio de la tarjeta es que el lead entre a GHL por la API. Configuración recomendada en producción: **API + webhook + SMTP**.

Ningún secreto lleva `NEXT_PUBLIC_`. Comportamiento por entorno:

- **Production / staging** (`APP_ENV`): sin ningún canal o sin `TURNSTILE_SECRET_KEY` real → 503 + log `[quote] MISCONFIGURED` (solo nombres de variables). Sin SMTP → funciona, pero cada envío registra el error "SMTP backup not configured". Sin GHL → solo correo, con error en cada envío. Sin Upstash → límite en memoria y error en cada envío.
- **Local** (`next dev`, o `APP_ENV=development` explícito): sin canales todo se simula (`simulated: true`, la UI muestra "Modo de prueba"); Turnstile usa las claves de prueba de Cloudflare.
- **Servidor compilado (`next start` / standalone) sin `APP_ENV`**, o con un `APP_ENV` de runtime que contradice al del build: **503** + `MISCONFIGURED ... APP_ENV (...)`. Nunca simula (`docs/deploy-hostinger.md`, sección 6).

---

## 6. Antispam y defensas

| Capa | Dónde | Qué hace | Si falta la cuenta |
| --- | --- | --- | --- |
| Cloudflare Turnstile | `cotizar/TurnstileWidget.tsx` + `lib/quote/turnstile.ts` | Widget "Managed" (`action=quote`). El servidor valida el token con `siteverify` (5 s), exige `action=quote` y, en production/staging, `hostname` = `www.d1sruptivos.com` o `d1sruptivos.com`. Tokens de un solo uso. | Local: claves de prueba de Cloudflare. Production/staging: **falla cerrado** (503). |
| Honeypot | Campo `qf_extra` (nombre sin significado para que navegadores y gestores de contraseñas no lo autollenen; `data-1p-ignore`, `data-lpignore`, `data-bwignore`) | Oculto; si llega con texto → 400 genérico. | — |
| Tiempo mínimo | `elapsedMs` | < 3 s → 400 genérico (señal débil; el filtro fuerte es Turnstile). | — |
| Rate limit | `lib/quote/rate-limit.ts` | Dos cubetas por IP (hash SHA-256 truncado): 30 intentos/hora (anti-flood, antes de Turnstile) y 5 envíos válidos y nuevos/hora (después de Turnstile e idempotencia). 429 + `Retry-After`. Tests: `e2e/quote-limits.spec.ts`. | Sin Upstash: memoria por instancia + error en cada envío. Si Upstash falla: **abierto** + error. |
| IP del cliente | `getClientIp` | Ignora `X-Real-IP`; toma la entrada `TRUSTED_PROXY_HOPS` (1 a 5, 1 por defecto) desde el final de `X-Forwarded-For` y exige que sea una IP válida (si no: `unknown`, cupo compartido). IPv6 se limita por `/64`. La misma IP va al rate limit, a Turnstile y a Meta CAPI. | Verificar el valor en staging (`docs/deploy-hostinger.md`, sección 10). Turnstile sigue siendo la barrera principal. |
| Correo de respaldo | `lib/quote/email.ts` | `Reply-To` revalidado (una sola dirección, sin espacios ni comas), asunto sin CR/LF ni caracteres de control (máx. 150), HTML escapado por React, sin acceso a archivos/URLs en nodemailer. Solo va al equipo, nunca al prospecto. | — |
| Llamadas a GHL | `lib/quote/ghl-api.ts`, `crm.ts` | Timeout 4 s por llamada y 8 s para todo el camino crítico, `redirect: "error"`, un solo reintento solo en 429/5xx; los IDs de respuesta se validan antes de usarlos en rutas; respuestas leídas con tope de 2 MiB (16 KiB para errores). Turnstile y Meta CAPI también leen con tope y sin seguir redirecciones. | — |
| Confirmación al prospecto | Workflow "Lead web" (GHL) | Máx. 1 por contacto cada 24 h (sección 3.6) y sin contenido del prospecto. | **Pendiente humano** (lo configura quien administre GHL). |

### 6.1 Para revisión de seguridad: relay y email-bombing (controles en GHL)

**El riesgo.** El formulario no verifica que el correo sea de quien lo escribe. Cada lead aceptado hace que GHL mande un correo **desde nuestro dominio** a esa dirección. Con el servidor ya no enviando nada al prospecto, el riesgo se trasladó al workflow de GHL:

- **Email-bombing:** alguien manda el formulario muchas veces con el correo de una víctima.
- **Relay de spam:** si el correo de confirmación incluye algo que escribió el visitante (nombre, empresa, mensaje), un atacante lo usa para mandar su texto o enlaces a terceros con nuestra reputación.
- **Reputación del dominio:** quejas de spam contra el remitente afectan a **todo** el correo de `d1sruptivos.com` (SPF/DKIM/DMARC).

Lo que ya frena el sitio (en código): Turnstile, 5 envíos/hora por IP (IPv6 por `/64`), honeypot, tiempo mínimo e idempotencia. Esto **no** frena un ataque distribuido (muchas IPs + resolución humana de Turnstile). Por eso estos controles en GHL son **obligatorios antes de publicar** el workflow (no se pueden implementar en el código del sitio):

| # | Dónde (GHL) | Control exacto | Por qué |
| --- | --- | --- | --- |
| 1 | Workflow de confirmación → acción **Send Email** | Plantilla **estática**: asunto y cuerpo fijos, saludo genérico ("¡Gracias!"). **Ningún** merge field del contacto (`{{contact.*}}`, campos personalizados, `{{inboundWebhookRequest.*}}`). Sin enlaces salvo a `https://www.d1sruptivos.com`. | Sin contenido del atacante no hay relay: lo peor que recibe una víctima es un "gracias" nuestro. |
| 2 | Misma acción | **From** = buzón del dominio verificado; **Reply-To** = buzón del equipo. Nunca el correo del contacto. | Evita que el correo parezca venir del prospecto o que las respuestas vayan a terceros. |
| 3 | Workflow de confirmación, **primer paso tras el trigger** | If/Else: el contacto **tiene** la etiqueta `confirmacion-cotizar-24h` → **terminar**. Si no: **Add Tag** `confirmacion-cotizar-24h` **antes** de **Send Email** (no después). Workflow aparte "Quitar tag confirmación": Wait 24 h → Remove Tag. | Máximo 1 correo por dirección cada 24 h. Poner la etiqueta antes del envío reduce la ventana en que dos envíos casi simultáneos mandan dos correos. |
| 4 | Estructura de workflows | La confirmación va en un workflow **propio** ("Confirmación cotización", trigger Opportunity Created en la etapa "Nuevo lead web"), separado del aviso interno, la tarea y el recordatorio. | **Interruptor de emergencia:** ante un ataque se pasa ese workflow a **Draft** y deja de salir correo hacia afuera, sin perder leads ni avisos internos. |
| 5 | Settings → Email Services | Enviar desde un **subdominio dedicado** (p. ej. `envios.d1sruptivos.com`) con SPF/DKIM propios, no desde el dominio raíz que usa Google Workspace (`docs/correo-spf-dkim-dmarc.md`). | Si el subdominio se quema, el correo del equipo (`@d1sruptivos.com`) no se ve afectado. |
| 6 | Workflow "Lead web (webhook)" (plan B) | Tratar `GHL_WEBHOOK_URL` como contraseña: solo en hPanel. Si se filtra, **borrar el trigger y crear uno nuevo** (URL nueva) y actualizar hPanel. | Quien tenga la URL crea contactos y dispara la confirmación **sin pasar** por Turnstile ni el rate limit del sitio. |
| 7 | Monitoreo (responsable de GHL) | Revisar una vez por semana (y tras cualquier pico) Email Stats del remitente: rebotes y quejas. Umbral de acción: quejas > 0.1 % o un pico de oportunidades "Nuevo lead web" sin actividad real → aplicar el control 4 y avisar a quien administre el sitio. | Detectar el abuso antes de que lo detecten Gmail/Outlook. |

**Riesgo relacionado (no es correo): sobrescritura de contactos existentes.** `POST /contacts/upsert` actualiza un contacto que ya exista con el mismo correo/teléfono: un visitante que escriba el correo de un cliente real puede cambiarle en el CRM el nombre, teléfono, empresa y campos personalizados. Mitigación operativa mientras no haya cambio de código: ventas **no** debe confiar en un teléfono o nombre recién cambiados de un contacto existente sin confirmarlo con el cliente (la nota de cada envío deja la referencia y el historial). Mitigación en código (decisión pendiente de `backend-forms` / Armando): para contactos existentes, no sobrescribir nombre/teléfono/empresa y dejar los datos nuevos solo en la nota.

---

## 7. Logs: qué queda registrado

Prefijo `[quote]`. Nunca se registra el email, teléfono ni mensaje completos: se usa la referencia (UUID), la inicial del nombre, la empresa, el email enmascarado (`q***@dominio.com`), los últimos 4 dígitos del teléfono, los servicios, el presupuesto, la longitud del mensaje y `utm_source`. Errores de proveedor: paso + código HTTP (p. ej. `GHL upsert_contact failed: HTTP 422 (...)`), con el mensaje de GHL recortado a 120 caracteres y con emails/teléfonos reemplazados por `[email]`/`[phone]`. Nunca el token ni la URL del webhook. Todo `error` llega a Sentry sin el resumen del lead (`docs/monitoreo.md`).

Eventos útiles: `lead delivered to GHL API`, `GHL API failed`, `GHL webhook failed`, `lead delivered ONLY by backup email (not in GHL)`, `delivery failed: lead NOT captured (502)`, `GHL custom fields missing in the sub-account`, `GHL follow-up failed (tags / note)`, `MISCONFIGURED`.

---

## 8. Atribución (UTMs, landing, referrer)

- `web/src/app/cotizar/attribution.ts` guarda en **`sessionStorage`** (no cookies; se borra al cerrar la pestaña) el **primer contacto** de la sesión: `utm_source/medium/campaign/term/content`, `gclid`, `fbclid`, la **ruta** de la landing (sin query) y el referrer **externo** reducido a `origen + ruta` (sin query ni fragmento, que pueden llevar datos personales). Un referrer del propio sitio se descarta.
- `web/src/app/cotizar/AttributionTracker.tsx` lo captura en la primera página que ve el visitante. Está montado una vez en `web/src/app/layout.tsx`, así que captura las UTMs aunque la persona entre por otra página (la navegación interna no conserva la query). `QuoteForm` también captura al montarse, como respaldo.
- Solo se envía al servidor cuando el visitante manda el formulario. El servidor vuelve a limpiar todo (límites de longitud, caracteres permitidos) y un valor inválido se descarta sin rechazar el lead.
- Legal: el aviso de privacidad debe mencionar que se guarda la fuente de la visita (UTMs, página de entrada y sitio de procedencia) junto con la solicitud. **Pendiente: abogado.**

---

## 9. Idempotencia y duplicados

- El navegador genera un UUID v4 por formulario y lo reutiliza en cada reintento.
- El servidor guarda el estado de la clave en Upstash Redis si está configurado (`SET NX`, compartido entre instancias) o en memoria: `pending` mientras procesa, `done` al terminar (24 h). Clave `done` → 200 `duplicate: true` sin tocar GHL; `pending` → 409; si la entrega falló, se libera para el reintento.
- Segunda red (solo vía API): oportunidad abierta del mismo contacto creada hace < 24 h → se reutiliza (sección 3.4). Tercera: el upsert de GHL no duplica contactos.
- Prefijos en Redis: `d1s:quote:rl` (envíos), `d1s:quote:rl:attempt` (intentos) y `d1s:quote:idem` (idempotencia). El antiguo `d1s:quote:rc` (límite de confirmaciones) ya no se usa.

---

## 10. Los 3 envíos reales de prueba (criterio de la tarjeta)

Requisitos: variables cargadas en **production**, campos y pipeline creados, workflow "Lead web" (y el de quitar tag) publicados, y si aplica el workflow del webhook.

1. **Lead nuevo con UTMs.** Ventana privada → `https://www.d1sruptivos.com/?utm_source=prueba&utm_medium=qa&utm_campaign=lanzamiento` → navegar a Cotizar → enviar con un correo propio accesible y el mensaje `PRUEBA 1 - borrar`. Verificar:
   - GHL → Contacts: contacto con nombre, empresa, teléfono, campos `servicio_de_interes`, `presupuesto`, `mensaje`, `utm_*`, `landing_page`; etiquetas `web`, `cotizar`, `utm:prueba`; una **nota** con la solicitud y la referencia.
   - GHL → Opportunities: "Web · <empresa>" en **Nuevo lead web**, sin monto.
   - Llega la **confirmación** al correo de prueba; el equipo recibe el **aviso interno**; existe la **tarea**.
   - Log del servidor: `[quote] lead delivered to GHL API { contact: 'created', opportunity: 'created' }` y ningún error.
2. **Mismo prospecto otra vez** (mismo email, mensaje `PRUEBA 2 - borrar`, otra pestaña privada). Verificar: **no** se crea otro contacto (se actualiza), se agrega otra nota, **no** se crea otra oportunidad (se reutiliza: log `opportunity: 'reused'`) y **no** llega otra confirmación.
3. **Respaldo** (en **staging**, no en producción): poner un `GHL_PRIVATE_TOKEN` inválido, reiniciar, enviar `PRUEBA 3 - borrar`. Verificar: entra por el **webhook** (log `GHL API failed` + `lead delivered to GHL webhook`). Luego quitar también `GHL_WEBHOOK_URL`, reiniciar y enviar otra vez: llega el **correo de respaldo** al `QUOTE_TO_EMAIL` con el aviso amarillo y, al darle Responder, el destinatario es el prospecto. Restaurar las variables.

Al final: borrar los contactos/oportunidades de prueba en GHL.

Prueba local sin llaves (no envía nada):

```bash
cd web
APP_ENV=development npm run build && APP_ENV=development PORT=3300 npm run start:standalone
curl -s -X POST http://localhost:3300/api/quote -H "Content-Type: application/json" \
  -d '{"name":"Prueba","company":"QA","email":"qa@example.com","phone":"+52 81 0000 0000","services":["Desarrollo web"],"budget":"","message":"Hola","idempotencyKey":"3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX","website":"","elapsedMs":9000,"attribution":{"utmSource":"prueba","landingPage":"/"}}'
# -> {"ok":true,"simulated":true}
```

Tests automáticos (`npm run test:e2e`): `e2e/quote-ghl.spec.ts` prueba la cadena completa con servidores **falsos locales** de GHL, webhook y SMTP (payloads exactos, encabezados `Authorization`/`Version`, reintentos, fallback, 503, idempotencia, logs sin datos personales); `e2e/quote-api.spec.ts` prueba el endpoint real en modo sin llaves; `e2e/quote-form.spec.ts` la UI con el endpoint simulado. **No tengas llaves reales en `web/.env.local` al correr los tests.**
