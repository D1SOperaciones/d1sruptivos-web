# QA final y checklist de lanzamiento

Gate de lanzamiento del sitio D1SRUPTIVOS (tarjeta 🟠 "QA final y checklist de lanzamiento").

- **Base revisada:** `integration/fase-6` (`821cb61`): Fases 1–4 + Fase 6 (deploy en Hostinger, `/cotizar` con GoHighLevel, IP de cliente con `TRUSTED_PROXY_HOPS`, atribución UTM global, rediseño del hero de casos). Rama de QA: `qa/web-launch-gate-fase-6` (trae el gate anterior de `qa/web-launch-gate`, actualizado).
- **Stack verificado:** Next.js 16.3.8, React 19.2.8, Node 24.19.0, `output: "standalone"` + `sharp` 0.35. Sin `web/.env.local`.
- **Hosting objetivo:** Hostinger (Node.js Web Apps: producción = `main`, staging = `develop`). Vercel queda solo como plan B; **Resend ya no existe** en el código.
- **Fecha:** 2026-10-02. **Autor:** qa-engineer. El GO final lo da `tech-lead`; la aprobación, Armando.

Leyenda: ✅ verificado con evidencia · ❌ falla / bloqueante · ⏳ Pendiente humano.

> **Actualización 2026-11-30** (PR #14 → `develop`, CI verde). El resto del documento es el registro del gate del 2026-10-02; esto es lo que cambió desde entonces:
>
> - **Node:** producción sigue en **Node 24** (`engines.node`), porque el selector de Hostinger solo ofrece 24. El CI corre la suite completa en Node 24 y además compila y pasa lint en Node 26, para cambiar en cuanto Hostinger lo ofrezca.
> - **Resuelto 3.c.2 (Luam sin tildes):** se reconstruyeron Á É Í Ó Ú Ü en `Luam-Bold.otf` (`web/scripts/fix-luam-accents.py`). ⏳ Confirmar que la licencia de la fuente permite modificarla.
> - **Resuelto 3.c.8:** ya no queda `RESEND_API_KEY` en `deploy-env.ts`; `correo-spf-dkim-dmarc.md` ya no describe Resend.
> - **Resuelto 3.c.9:** el caso COMEXI enlaza a `https://comexi.com/`.
> - **`/cotizar` endurecido:** honeypot renombrado a `qf_extra` (el autollenado podía rechazar leads), chequeo de `Origin` tolerante al proxy de Hostinger, rate limit en dos cubetas (5 envíos válidos/h + 30 intentos/h). Tests: `e2e/quote-limits.spec.ts`. ⏳ Verificar el origen en staging (`deploy-hostinger.md` §10).
> - **Paleta oficial** únicamente; año del footer dinámico; contenido con `Reveal` visible sin JavaScript.
> - **3.c.12 (`/contacto/` en 2 saltos):** se mantiene; ambos saltos son permanentes y es el comportamiento estándar documentado en `redirecciones-301.md`.
> - Dependabot abre sus PRs contra `develop` (antes `main`).
> - Siguen abiertos: H1–H15, 3.c.1, 3.c.3–3.c.7, 3.c.10, 3.c.11, 3.c.13.

---

## 1. Checklist de la tarjeta

### 1.1 Tarjetas 🔴 (estado técnico según el código)

| 🔴 Tarjeta | Código / docs | Estado | Falta (humano) |
| --- | --- | --- | --- |
| Dominio + SSL + `www` primario | `src/lib/domains.ts` + `host-redirects.ts`: 301 por host apex → `https://www.d1sruptivos.com` conservando ruta y query; las rutas legadas en el apex saltan directo a su destino nuevo (1 salto). Cero `tu-dominio` en `src/` y HTML. Guía `docs/dominio-dns.md`. | ✅ código · ⏳ DNS | DNS de Namecheap → Hostinger, SSL emitido y "Force HTTPS" en hPanel. |
| Deploy a producción (Hostinger) | `docs/deploy-hostinger.md`; build standalone + `postbuild` (`prepare-standalone.mjs`); salvaguarda `deploy-env.ts` (build falla sin `APP_ENV` en un deploy; error ruidoso si runtime y build no coinciden); staging con `Disallow` + `X-Robots-Tag: noindex, nofollow`. `.env.example` documentado (scope, entorno, responsable). | ✅ código · ⏳ cuenta | 2 Web Apps en hPanel (plan Unlimited), rama `develop`, variables por app. |
| Backend real de `/cotizar` | `POST /api/quote` → GHL API v2 (upsert de contacto + oportunidad) → webhook GHL (plan B) → correo de respaldo SMTP. Confirmación al prospecto la manda el workflow de GHL. Modo estricto en production/staging (503 sin canal o sin Turnstile real). | ✅ | Cuenta GHL configurada y 3 envíos reales (1.3). |
| Antispam en `/cotizar` | Turnstile en servidor, honeypot, tiempo mínimo 3 s, rate limit 5 envíos válidos/h + 30 intentos/h por IP (IP = entrada N desde la derecha de `X-Forwarded-For`, `TRUSTED_PROXY_HOPS`; IPv6 por /64), controles anti-reenvío en GHL (`cotizar-backend.md` §6.1). | ✅ | Llaves Turnstile reales; verificar `TRUSTED_PROXY_HOPS` en staging. |
| SPF / DKIM / DMARC | Guía `docs/correo-spf-dkim-dmarc.md` (**desactualizada: aún describe Resend**, ver 3.c). | ⏳ | Dominio de envío en GHL (LC Email) + SPF/DKIM/DMARC. |
| Aviso de privacidad y Términos | Estructura con `[PENDIENTE: abogado]` (10 por página); `noindex, follow` y fuera del sitemap. | ✅ estructura · ❌ texto | **Texto legal del abogado.** |
| Banner de cookies | Consent Mode v2 (todo `denied`), banner SSR, preferencias reabribles; sin consentimiento, 0 requests a Google/Meta. | ✅ | Validar el copy con el abogado. |
| 404 y páginas de error | 404 real, `noindex`, de marca; `error.tsx`, `global-error.tsx`. | ✅ | — |

### 1.2 Navegadores y dispositivos

| Navegador / dispositivo | Cómo | Estado |
| --- | --- | --- |
| Chrome desktop 1280×800 | Proyecto `desktop` (suite completa) | ✅ |
| Edge desktop 1280×800 | Proyecto `edge-desktop` (Edge del sistema) — `e2e/launch-gate.spec.ts` | ✅ |
| Android (Chrome) | `android-emulated` (Pixel 7) + `mobile` 375×812 (suite completa) | ✅ emulado |
| iPhone (Safari) | `iphone-emulated` (iPhone 13 sobre **Chromium**). **No es WebKit real.** | ✅ emulado · ⏳ real |
| Tablet 768×1024 | Proyecto `tablet` (suite completa) | ✅ |
| Safari macOS / iOS reales | Manual | ⏳ |

`launch-gate.spec.ts` en los 6 proyectos: las 12 rutas (home, `/cotizar`, `/equipo`, legales y los 7 casos generados desde `data.ts`) con 200, un `h1`, header/footer, sin overflow horizontal y sin errores JS; nav a `/equipo`; 404 de marca; botón de WhatsApp; `/cotizar` de punta a punta contra la API real (modo simulado); y **(nuevo en Fase 6)** atribución de primer toque: aterrizar en `/portafolio/comexi?utm_…&gclid=…&email=…`, navegar y cotizar → el `POST /api/quote` lleva `utmSource/Medium/Campaign`, `gclid` y `landingPage: /portafolio/comexi` (gana el primer toque, no el segundo) y no lleva el parámetro ajeno.

**Checklist manual en Safari real (iPhone + Mac)** — Pendiente humano:
1. Home: hero completo, menú hamburguesa abre y cierra, anclas Servicios / Portafolio / Nosotros.
2. Banner de cookies: aparece en la primera visita, "Solo necesarias" lo cierra y no vuelve; "Preferencias de cookies" en el Footer lo reabre.
3. El botón de WhatsApp no tapa el banner ni "Enviar solicitud"; abre WhatsApp con el mensaje.
4. `/cotizar`: el teclado no tapa campos, Turnstile carga (producción), los errores aparecen bajo cada campo.
5. Casos Sunflower Garden y Capital Ferretera: hero con isotipo, marquee "Impulsamos", `StatBadge`, timeline de 2 columnas legible, "Visitar sitio real" abre en otra pestaña.
6. URL inventada → 404 de marca. Teléfono en horizontal en home y `/cotizar`: sin scroll lateral.

### 1.3 `/cotizar`: GHL, respaldo y confirmación

| Escenario | Evidencia | Estado |
| --- | --- | --- |
| Flujo UI completo contra la API real sin canales (`APP_ENV=development`) → 200 `{ ok: true, simulated: true }` + "¡Cotización enviada!" + "Modo de prueba" | `launch-gate.spec.ts` (6 proyectos) | ✅ |
| Cadena GHL: upsert + oportunidad con payloads exactos, reintento único en 5xx/429, timeout, sin redirecciones, API falla → webhook, ambos fallan → SMTP, todo falla → 502, idempotencia (1 oportunidad por envío doble) | `e2e/quote-ghl.spec.ts` (fakes locales) | ✅ |
| Rechazos 400/403/413/415/429/405 | `e2e/quote-api.spec.ts`, `quote-security.spec.ts`, `quote-hardening.spec.ts` | ✅ |
| IP de cliente (`TRUSTED_PROXY_HOPS`, X-Real-IP ignorado, IPv6 /64) | `e2e/client-ip.spec.ts` | ✅ |
| Standalone `APP_ENV=production` sin canales → **503** (no finge éxito) | `HTTP/1.1 503` `{"ok":false,"error":"service_unavailable",…}`; log `MISCONFIGURED` con `no delivery channel (GHL_PRIVATE_TOKEN + ids, GHL_WEBHOOK_URL or SMTP_*)` y `TURNSTILE_SECRET_KEY`. Unit: `launch-gate.spec.ts` (production y staging; secreto de prueba rechazado; webhook + secreto real aceptado con aviso "SMTP backup not configured"). | ✅ |
| Standalone `APP_ENV=staging` sin canales → 503 | `curl` → `HTTP/1.1 503` | ✅ |
| Build de producción arrancado con `APP_ENV=development` → 503 + banner `[env] DEPLOYMENT ENVIRONMENT PROBLEM` | `curl` + log del servidor | ✅ |
| `next build` sin `APP_ENV` con `GHL_WEBHOOK_URL` presente → el build **falla** ("Build stopped (see docs/deploy-hostinger.md)") | salida del build | ✅ |
| **3 envíos reales en producción** (lead nuevo con UTMs, mismo prospecto sin duplicar ni reconfirmar, respaldo webhook → SMTP en staging) | `docs/cotizar-backend.md` §10 | ⏳ |

### 1.4 Links rotos

`npm run qa:links -- --url http://localhost:3651` (standalone `APP_ENV=production`):

- **Internos: 12 páginas + 203 assets, todos 200. 0 redirecciones internas, 0 anclas rotas.** ✅
- **Externos (14 únicos):**

| Link | Status | Dónde | Nota |
| --- | --- | --- | --- |
| `https://www.instagram.com/d1sruptivos` | 200 | Footer | ✅ |
| `https://www.behance.net/d1sruptivos` | 200 | Footer | ✅ |
| `https://www.facebook.com/share/1EjKLYHqsV/?mibextid=wwXIfr` | **400** (cliente automático) | Footer + JSON-LD `sameAs` | ⏳ Enlace de "compartir", no la URL de la página. Revisarlo en navegador y cambiarlo por la URL canónica. |
| `https://sunflowergarden.mx/` | 200 | caso Sunflower | ✅ |
| `https://romeroflowershop.com/` | 200 | caso Romero (nuevo) | ✅ |
| `https://www.comexi.com/` | **403** al crawler → `https://comexi.com/`; **200** con UA de navegador | caso COMEXI (nuevo) | ✅ (bloqueo anti-bot de LiteSpeed). Mejora: usar `https://comexi.com/` directo y ahorrar el salto. |
| `https://wa.me/528135767473?text=…` (8 variantes) | 200 → `api.whatsapp.com` | Botón flotante | ✅ (confirmar que es WhatsApp Business) |
| `mailto:d1sruptivos.int@gmail.com`, `tel:+528135767473` | no se solicitan | Footer | ⏳ ¿El correo público seguirá siendo Gmail? |

### 1.5 Placeholders y TODO

`npm run scan:placeholders -- --url http://localhost:3651` → **80 coincidencias (35 bloqueantes / 45 aceptables)**. Barrido extra del HTML de las 12 rutas + 404: **0 `lorem`, 0 `tu-dominio`, 0 `TODO`**, 0 correos `example.*`.

**Visible para el usuario:**

| Página | Hallazgo | Clasificación | Justificación |
| --- | --- | --- | --- |
| `/equipo` | 6 × `[PLACEHOLDER: foto]` (`PlaceholderAvatar.tsx:28`), `Alejo [APELLIDO PENDIENTE]` (`data.ts:120`) y **6 frases entrecomilladas inventadas** atribuidas a cada integrante (`data.ts:122-152`, `// TODO(contenido): frase inventada, validar con el integrante`). Página enlazada desde Nav y Footer e indexable (canonical propio; fuera del sitemap). | ❌ **Bloqueante** (contenido) | Huecos visibles y citas no validadas con nombre y apellido. Cherno enviará pronto las fotos; sigue siendo bloqueante de contenido, no de código. |
| Los 7 casos `/portafolio/*` | 4 recuadros `[PLACEHOLDER: …]` por caso (2 en MTS Luxury Travels): 26 en total (`PortfolioMedia.tsx:33`, `PlaceholderPhoto.tsx:11` vía `portafolio/[slug]/page.tsx:257-344`). | ✅ **Resuelto** (rediseño `feat/web-redesign-on-fase-6`) | Los recuadros de relleno se eliminaron: cada caso muestra solo imágenes reales (la foto del cliente deja de repetirse junto a la historia; MTS conserva sus mockups; los casos con `website` llevan la mockup web o, mientras falte, un marco "Captura de la web" sin texto `[PLACEHOLDER]`). `PlaceholderPhoto` ya no existe. Pendiente de contenido: mockup web de COMEXI. |
| `/aviso-de-privacidad`, `/terminos` | `[PENDIENTE: abogado]` ×10 en cada una. | ❌ **Bloqueante** (legal) | Sin aviso válido no se deben recabar datos en `/cotizar` (LFPDPPP). |
| Home (Testimonios) | 3 testimonios sin validar (`Testimonials.tsx:3-19`), sin marcador. | ❌ **Bloqueante** (contenido) | Regla del proyecto: no publicar testimonios no validados. |
| Correo de confirmación (GHL) | El texto sugerido lleva `[PENDIENTE: SLA de respuesta]` (`cotizar-backend.md` §3.6). Ya no está en el código (Resend eliminado). | ❌ **Bloqueante** (contenido, en GHL) | Lo recibe cada prospecto. Armando define el SLA al crear el workflow. |
| Casos Sunflower y Romero | Cifras en `StatBadge` y timeline (+150 %, $20 M MXN, $1.1–1.2 M MXN mensuales; Romero $30k → $700k MXN, 900 → 20k seguidores, 4.6★ con 62 reseñas). | Aceptable con condición | Las cargó Cherno; confirmar que cada cliente aprobó publicarlas (riesgo 3.c). |
| `/cotizar` | `placeholder=` de inputs ("Tu nombre", "tu@email.com", "+52 33 0000 0000"…). | Aceptable | Pistas de formato de UI (la lada 33 es Guadalajara; la agencia es de Monterrey, 81). |

**En código (no visibles), aceptables pero a cerrar:** `TODO(contenido)` de alt de fotos en `data.ts:165, 245, 298, 327, 347, 367, 397`; `contact.ts:5, 29, 34, 41` (dirección, WhatsApp Business, mensajes); `json-ld.tsx:11, 180`; `sitemap.ts:11, 16`; `aviso-de-privacidad/page.tsx:10`; `terminos/page.tsx:10`; `legal.ts:5`; `ConsentBanner.tsx:35` (TODO legal). Identificadores `PlaceholderAvatar` / `PlaceholderPhoto` / `PhotoOrPlaceholder`: código, su salida ya se cuenta arriba.

### 1.6 Banner de cookies, legales y 404

| Verificación | Evidencia | Estado |
| --- | --- | --- |
| Sin decisión: 0 requests a GTM / GA / Meta; Consent Mode `default` denied | `consent.spec.ts` (3 viewports) | ✅ |
| Aceptar / Solo necesarias / Configurar / Esc / reapertura / versión vieja | `consent.spec.ts` | ✅ |
| Link del banner → `/aviso-de-privacidad#cookies` en pantalla | `launch-gate.spec.ts` | ✅ |
| Aviso y Términos `noindex` mientras tengan marcadores | `launch-gate.spec.ts` | ✅ |
| 404 real (404, marca, `noindex`, sin canonical) | `not-found.spec.ts`, `seo.spec.ts`, `launch-gate.spec.ts` | ✅ |

### 1.7 Build, lint, audit y E2E

| Comando (en `web/`) | Resultado | Estado |
| --- | --- | --- |
| `npm ci` | OK | ✅ |
| `npm run lint` | sin salida (0 errores, 0 warnings) | ✅ |
| `npx tsc --noEmit` (después del build) | sin errores | ✅ |
| `APP_ENV=development npm run build` | OK, 32 páginas, `postbuild` copia `public` y `.next/static` al standalone, sin avisos | ✅ |
| `APP_ENV=production NEXT_PUBLIC_SITE_URL=https://www.d1sruptivos.com npm run build` | OK, sin avisos | ✅ |
| `APP_ENV=staging NEXT_PUBLIC_SITE_URL=https://staging.d1sruptivos.com npm run build` | OK, sin avisos | ✅ |
| `npm audit --omit=dev` | `found 0 vulnerabilities` | ✅ |
| `npm audit` (incluye dev) | 5 high: `braces` (ReDoS/stack) en la cadena de `eslint-config-next` → solo herramienta de lint, no llega al servidor ni al bundle | ⚠️ no bloqueante |
| `E2E_PORT=3650 npm run test:e2e` (webServer = build + standalone) | **533 passed, 406 skipped, 0 failed, 0 flaky** (3.3 min, 6 proyectos) | ✅ |

Los "skipped" son intencionales: tests unitarios, de API y SEO que corren una vez (proyecto `desktop`) y specs que no aplican a los proyectos de launch-gate.

---

## 2. Verificaciones técnicas extra

### 2.1 Smoke del standalone (`node .next/standalone/server.js`)

| Verificación | `APP_ENV=production` (`:3651`) | `APP_ENV=staging` (`:3653`) |
| --- | --- | --- |
| `robots.txt` | `Allow: /` + `Sitemap: https://www.d1sruptivos.com/sitemap.xml` ✅ | `Disallow: /` ✅ |
| `X-Robots-Tag` | ausente ✅ | `noindex, nofollow` en `/`, `/cotizar`, casos, `robots.txt`, `/_next/image` y 404 ✅ |
| Sitemap / canonical | 9 `<loc>` con `https://www.d1sruptivos.com`; canonical www en `/`, `/cotizar`, `/equipo`, `/portafolio/capital-ferretera` ✅ | `https://staging.d1sruptivos.com/…` ✅ |
| Headers | CSP enforced (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, `upgrade-insecure-requests`), HSTS 2 años + subdominios, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP. **Sin `X-Powered-By`.** ✅ | Iguales ✅ |
| 301 apex → www (`Host: d1sruptivos.com`) | `/portafolio/comexi?utm_source=qa` → `301 https://www.d1sruptivos.com/portafolio/comexi?utm_source=qa`; `/contacto` → `301 https://www.d1sruptivos.com/cotizar` (1 salto); `Host: www…` → 200 ✅ | `/equipo` → 301 a www ✅ |
| `/_next/image` (sharp en el standalone) | foto de Sunflower `w=1080`: `image/avif` 68 KB con `Accept: avif`, `image/webp` 101 KB con `Accept: webp`; isotipo: avif / webp / png según `Accept` ✅ | `image/avif` ✅ |
| `POST /api/quote` sin canales | **503** + log `MISCONFIGURED` ✅ | **503** ✅ |

### 2.2 Lighthouse móvil (Lighthouse 13, Chrome del sistema headless, standalone `APP_ENV=production`; mediana de 3)

| Ruta | Perf (3 corridas) → mediana | A11y | BP | SEO | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 89 / 91 / 91 → **91** | 100 | 100 | 100 | 3.51 s | 44 ms | 0 |
| `/cotizar` | 93 / 93 / 94 → **93** | 100 | 100 | 100 | 3.20 s | 38 ms | 0 |
| `/portafolio/sunflower-garden` | 91 / 91 / 90 → **91** | 100 | 100 | 100 | 3.53 s | 33 ms | 0 |
| `/portafolio/capital-ferretera` | 90 / 90 / 90 → **90** | 100 | 100 | 100 | 3.58 s | 31 ms | 0 |

Metas (Perf ≥ 90, A11y ≥ 95, BP y SEO 100): **cumplidas en las 4 rutas, con margen mínimo** (bajó de 94–96 en Fase 4). Elemento LCP: en home y casos es la imagen decorativa del isotipo (`fetchpriority="high"`, render delay 215–313 ms); en `/cotizar`, el texto del banner de cookies. Reportes en `web/lighthouse/qa-f6/` (ignorado por git).

### 2.3 Secretos en `.next/static`

Grep de `RESEND_API_KEY`, `TURNSTILE_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, `META_CAPI_ACCESS_TOKEN`, `GHL_PRIVATE_TOKEN`, `GHL_WEBHOOK`, `SMTP_PASS`, `SENTRY_AUTH`, `sntrys_`, `-----BEGIN` y `services.leadconnectorhq.com`: **0 coincidencias. 0 archivos `.map`.** ✅

### 2.4 Revisión visual (375 / 768 / 1280)

`npm run qa:screenshots -- --url http://localhost:3654` → 25 capturas (home, `/cotizar`, `/equipo`, 404, Sunflower Garden, COMEXI, Romero Flower y Capital Ferretera en 3 anchos + home 375 con banner). **0 desbordes horizontales.**

- Hero nuevo de casos (isotipo gris cortado en la esquina, sin panel de logo), `StatBadge` (3 en fila en desktop, apilados en móvil) y timeline de 2 columnas con galería a la derecha: correctos en los 3 anchos.
- Huecos `[PLACEHOLDER …]` en galerías y `/equipo`: ver 1.5.
- **Tipografía Luam sin tildes en mayúsculas:** los títulos en Luam se ven "LA EJECUCION", "HACIA DONDE VAN", "QUE HICIMOS", "CAPITAL FERRETERA, AHORA TAMBIEN EN LINEA", aunque el HTML sí tiene `ejecución`, `dónde`, `qué`, `también`, `línea`. Accesibilidad y SEO no se afectan (el texto es correcto); es visual. Ver 3.c.

---

## 3. Hallazgos clasificados

### (a) Bloqueantes de código

**Ninguno.** Lint, tipos, 3 builds (development / production / staging), audit de producción y 533 tests limpios; smoke del standalone correcto en production y staging.

Los huecos de galería de los casos ya no se pintan (rediseño `feat/web-redesign-on-fase-6`: `PlaceholderPhoto` eliminado). Si Armando decide lanzar sin el contenido pendiente, falta el mismo criterio para `/equipo`: ocultar la página (Nav, Footer, `noindex`) o mostrar solo nombre + rol, sin avatar de relleno ni frases inventadas.

### (b) Bloqueantes humanos (stack Hostinger + GoHighLevel)

| # | Qué | Responsable |
| --- | --- | --- |
| H1 | **DNS y SSL:** `d1sruptivos.com` en Namecheap → Hostinger (`www` primario; el apex lo redirige la app), SSL emitido y "Force HTTPS" activo en hPanel. Staging: `staging.d1sruptivos.com`. | Armando + infra-devops |
| H2 | **Hostinger:** 2 Web Apps Node.js (producción ← `main`, staging ← `develop`; el plan debe permitir 2), Node 24, y en cada app `APP_ENV` (`production` / `staging`) y `NEXT_PUBLIC_SITE_URL`. Sin `APP_ENV` el build falla a propósito. | Armando + infra-devops |
| H3 | **GoHighLevel:** Private Integration (`GHL_PRIVATE_TOKEN`, `GHL_LOCATION_ID`, `GHL_PIPELINE_ID`, `GHL_PIPELINE_STAGE_ID`), campos personalizados, etapa "Nuevo lead web", workflows "Lead web" + "Quitar tag confirmación" con los controles anti-reenvío (`cotizar-backend.md` §3 y §6.1) y `GHL_WEBHOOK_URL` (plan B, recomendado). | Armando |
| H4 | **Turnstile real:** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (hostnames www, apex y staging). Sin ellos, `/cotizar` responde 503. Recomendado: Upstash (`UPSTASH_REDIS_REST_URL/TOKEN`); sin él el límite es en memoria y production registra un error en cada envío. | Armando |
| H5 | **Correo de respaldo SMTP** (recomendado, sin él una caída de GHL pierde leads): `SMTP_HOST/PORT/SECURE/USER/PASS` (contraseña de aplicación), `QUOTE_FALLBACK_FROM`, `QUOTE_TO_EMAIL`. | Armando |
| H6 | **Entregabilidad:** dominio de envío verificado en GHL (LC Email) con SPF/DKIM, SPF de Google para el SMTP, DMARC `p=none` → `quarantine`. Antes: actualizar `docs/correo-spf-dkim-dmarc.md` (todavía describe Resend). | Armando + infra-devops |
| H7 | **IP real del visitante:** verificar en staging la cadena `X-Forwarded-For` de Hostinger y fijar `TRUSTED_PROXY_HOPS` (1 sin CDN, probablemente 2 con CDN) (`deploy-hostinger.md` §10). | tech-lead + infra-devops |
| H8 | **Pruebas en el deploy real:** verificación de `deploy-hostinger.md` §7 (robots, headers, AVIF, 301 apex) y los **3 envíos reales** de `cotizar-backend.md` §10 (lead con UTMs, mismo prospecto sin duplicar, respaldo webhook → SMTP en staging). | Armando + backend-forms + QA |
| H9 | **Texto legal** del Aviso de privacidad y los Términos (`[PENDIENTE: abogado]` ×10 cada uno) y copy del banner de cookies. Después: quitar `noindex` y agregar ambas al sitemap. | Abogado + Armando |
| H10 | **`/equipo`:** 6 fotos (Cherno las enviará), apellido de Alejo y validar o quitar las 6 frases inventadas (o decidir ocultar la página, ver 3.a). | Cherno / Armando + client-content-writer |
| H11 | **Galerías de los 7 casos:** 26 huecos `[PLACEHOLDER]` (Cherno enviará las imágenes; o decidir ocultarlos, ver 3.a). | Cherno / Armando |
| H12 | **Testimonios de la home** (Sunflower Garden, Romero Flower Shop, MiLoveUp): validar con cada cliente o retirarlos. | Armando |
| H13 | **SLA de respuesta** en la confirmación al prospecto y en la tarea del workflow de GHL (`[PENDIENTE: SLA de respuesta]`). | Armando |
| H14 | **Safari real** (iPhone y Mac) con el checklist de 1.2. | Armando / QA manual |
| H15 | Aprobación final. | Armando |

Ya no aplican del gate anterior: Vercel Pro, variables de Vercel, Resend (cuenta, dominio y `RESEND_API_KEY`) y el SLA dentro de `QuoteConfirmationEmail.tsx` (archivo eliminado).

### (c) No bloqueantes (riesgos / mejoras)

1. **Performance con margen mínimo:** Perf 90–93 (era 94–96) y LCP simulado 3.2–3.6 s. Un cambio pequeño (más imágenes, una fuente) puede bajarla de 90. El LCP de casos y home es el isotipo decorativo: `performance-engineer` puede revisar si conviene que no sea el LCP (más pequeño, CSS o sin `fetchpriority`). Medir otra vez en el dominio real.
2. **Luam sin tildes en mayúsculas** (2.4): probablemente la fuente no trae los glifos acentuados o los dibuja sin tilde. Revisar con diseño / `frontend-engineer` (otra fuente para esos caracteres o redactar sin depender de mayúsculas). Pasos: abrir `/portafolio/sunflower-garden`, ver el paso 4 del timeline: dice "LA EJECUCION"; en el HTML es "La ejecución".
3. **Ruido en logs con slugs inexistentes:** `GET /portafolio/no-existe` responde 404 correcto, pero el servidor imprime `Error: Internal: NoFallbackError` (3 veces en la suite, `dynamicParams = false`). Confirmar en staging, con DSN de Sentry, que no llega a Sentry como error (alertas falsas).
4. Link de Facebook tipo "share" (400 automático), también en JSON-LD `sameAs`.
5. Confirmar el número de WhatsApp Business y si el correo público seguirá siendo `d1sruptivos.int@gmail.com`.
6. Cifras de Sunflower Garden y Romero Flower Shop: confirmar que cada cliente aprobó publicarlas.
7. `npm audit` dev: 5 high en la cadena `eslint-config-next` → `fast-glob` → `braces`. Solo herramientas de lint; esperar la actualización de `eslint-config-next` (no usar `audit fix --force`, baja a la v14).
8. Docs desactualizadas: `docs/correo-spf-dkim-dmarc.md` (Resend); `deploy-env.ts` sigue listando `RESEND_API_KEY` como señal de deploy (inofensivo).
9. `https://www.comexi.com/` redirige a `https://comexi.com/` y responde 403 a crawlers: usar la URL sin `www`.
10. Atribución: si alguien aterriza con UTMs y se va a otra página antes de que hidrate la primera (< 1 s), se guarda el segundo toque. Marginal.
11. Arrancar sin GA4 / Meta Pixel / CAPI / Sentry si no hay cuentas: el sitio funciona, pero sin medición ni monitoreo.
12. `/contacto/` (con barra final) redirige en 2 saltos (308 + 301). El placeholder del teléfono usa lada 33.
13. `iphone-emulated` y `android-emulated` son emulación sobre Chrome (de ahí H14).

---

## 4. Cómo reproducir (en `web/`, sin `web/.env.local`)

```bash
npm ci
npm run lint
APP_ENV=development npm run build && npx tsc --noEmit
npm audit --omit=dev
E2E_PORT=3650 npm run test:e2e        # 6 proyectos; el webServer hace build + standalone con APP_ENV=development

# Producción (standalone)
APP_ENV=production NEXT_PUBLIC_SITE_URL=https://www.d1sruptivos.com npm run build
APP_ENV=production PORT=3651 node .next/standalone/server.js        # en otra terminal
curl -s http://localhost:3651/robots.txt
curl -sI http://localhost:3651/ | grep -iE "content-security|strict-transport|x-frame|x-robots|x-powered"
curl -sI -H "Host: d1sruptivos.com" "http://localhost:3651/portafolio/comexi?utm_source=qa"   # 301 -> www
curl -s -o /dev/null -D - -H "Accept: image/avif,image/webp,*/*" \
  "http://localhost:3651/_next/image?url=%2Fclients%2Fsunflower-garden%2Fphoto.jpg&w=1080&q=75"  # image/avif
curl -s -X POST http://localhost:3651/api/quote -H "Origin: http://localhost:3651" -H "Content-Type: application/json" \
  -d '{"name":"Prueba","company":"QA","email":"qa@example.com","phone":"+52 81 0000 0000","services":["Desarrollo web"],"budget":"","message":"Hola","idempotencyKey":"3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX","website":"","elapsedMs":9000}'
# -> 503 service_unavailable
npm run qa:links -- --url http://localhost:3651
npm run scan:placeholders -- --url http://localhost:3651
npx -y lighthouse@13 http://localhost:3651/ --chrome-path="C:\Program Files\Google\Chrome\Application\chrome.exe" \
  --chrome-flags="--headless=new" --only-categories=performance,accessibility,best-practices,seo \
  --output=html --output=json --output-path=lighthouse/qa-f6/home-1

# Staging
APP_ENV=staging NEXT_PUBLIC_SITE_URL=https://staging.d1sruptivos.com npm run build
APP_ENV=staging PORT=3653 node .next/standalone/server.js
curl -s http://localhost:3653/robots.txt                     # Disallow: /
curl -sI http://localhost:3653/ | grep -i x-robots-tag        # noindex, nofollow

# Salvaguarda: debe FALLAR
GHL_WEBHOOK_URL=https://services.leadconnectorhq.com/hooks/x/webhook-trigger/y npx next build
```

---

## 5. Veredicto

```
Veredicto: NO-GO
Bloqueantes abiertos:
  (a) Código: ninguno.
  (b) Humanos: H1 DNS/SSL hacia Hostinger · H2 2 Web Apps + APP_ENV/NEXT_PUBLIC_SITE_URL ·
      H3 GoHighLevel (token, ids, campos, workflows anti-reenvío, webhook) · H4 Turnstile real
      (sin él /cotizar da 503) + Upstash recomendado · H5 SMTP de respaldo · H6 dominio de envío
      en GHL + SPF/DKIM/DMARC · H7 TRUSTED_PROXY_HOPS verificado en staging · H8 smoke del deploy
      + 3 envíos reales · H9 texto legal ([PENDIENTE: abogado] visible) · H10 /equipo (fotos,
      apellido, 6 frases inventadas) · H11 26 huecos [PLACEHOLDER] en las galerías · H12
      testimonios sin validar · H13 SLA en la confirmación de GHL · H14 Safari real ·
      H15 aprobación de Armando.
  (H10 y H11: Cherno enviará las imágenes; también se pueden destrabar con un cambio de
  frontend-engineer si Armando decide lanzar sin ese contenido, ver 3.a.)
Evidencia: lint 0 · tsc 0 · build OK en development/production/staging · npm audit --omit=dev 0 ·
  Playwright 533 passed, 0 failed (6 proyectos, incl. Edge real y emulación Android/iPhone) ·
  standalone production: robots Allow + sitemap www, sin X-Robots-Tag, headers completos sin
  X-Powered-By, 301 apex→www con query, /_next/image AVIF/WebP, /api/quote 503 sin canales ·
  standalone staging: Disallow + X-Robots-Tag noindex,nofollow, canonical staging, 503 ·
  build sin APP_ENV en un deploy falla · runtime contradictorio → 503 · Lighthouse móvil
  (mediana de 3) perf 90–93, a11y 100, BP 100, SEO 100 en las 4 rutas · links internos
  12 páginas + 203 assets = 200 · 0 secretos y 0 .map en .next/static · capturas 375/768/1280
  sin overflow.
Riesgos aceptados (propuestos, los acepta tech-lead/Armando): perf con margen mínimo (90) ·
  Luam sin tildes en mayúsculas · log NoFallbackError en slugs inexistentes · link de Facebook
  "share" · WhatsApp/correo público por confirmar · cifras de clientes por confirmar · audit dev
  (eslint) · docs de correo desactualizadas · arrancar sin GA4/Meta/Sentry si no hay cuentas ·
  /contacto/ en 2 saltos · iPhone/Android emulados, no reales.
```

Cuando se cierren los bloqueantes humanos, se repite el gate contra el deploy de producción: `npm run test:e2e`, `qa:links` y `scan:placeholders` con `--url https://www.d1sruptivos.com`, Lighthouse en el dominio real, el checklist de Safari y los 3 envíos reales. Si todo sale limpio, el veredicto pasa a GO.
