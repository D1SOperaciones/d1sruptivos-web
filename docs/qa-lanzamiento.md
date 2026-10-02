# QA final y checklist de lanzamiento

Gate de lanzamiento del sitio D1SRUPTIVOS (tarjeta 🟠 "QA final y checklist de lanzamiento").

- **Base revisada:** `phase/fase-4` (`0b25f1a`, Fases 1–4 integradas = PRs #1–#5). Rama de QA: `qa/web-launch-gate`.
- **Stack verificado:** Next.js 16.3.8, React 19.2.8, Node 24.19.0. Sin `web/.env.local` (solo `.env.example`).
- **Fecha:** 2026-10-02. **Autor:** qa-engineer. El GO final lo da `tech-lead`; la aprobación, Armando.

Leyenda: ✅ verificado con evidencia · ❌ falla / bloqueante · ⏳ Pendiente humano.

---

## 1. Checklist de la tarjeta

### 1.1 Tarjetas 🔴 (estado técnico según el código)

El estado en Trello lo cruza `tech-lead` (sin acceso desde QA). Aquí, lo que el código y la documentación permiten afirmar:

| 🔴 Tarjeta | Código / docs | Estado | Falta (humano) |
| --- | --- | --- | --- |
| Dominio + SSL + reemplazo de `tu-dominio.com` | `src/lib/site.ts`: `NEXT_PUBLIC_SITE_URL` → fallback `https://www.d1sruptivos.com` en Production. Cero `tu-dominio` en `src/` y en el HTML. Guía `docs/dominio-dns.md`. | ✅ código · ⏳ DNS | DNS en Namecheap → Vercel, `www` primario, apex → `www`, SSL emitido. |
| Deploy a producción (Git + Vercel + env) | `docs/deploy-vercel.md`; `.env.example` documenta 20 variables con scope, entorno y responsable; ninguna secreta con `NEXT_PUBLIC_`. | ✅ código · ⏳ cuenta | Proyecto Vercel (plan **Pro**, uso comercial), variables cargadas en Production. |
| Backend real de `/cotizar` | `POST /api/quote`: Resend (interno + confirmación) + webhook GHL; idempotencia; modo estricto en Production (503 sin llaves). | ✅ | Cuentas Resend / GHL y prueba real (punto 1.3). |
| Antispam en `/cotizar` | Turnstile validado en servidor, honeypot, tiempo mínimo 3 s, rate limit 5/h/IP (Upstash o memoria), límite de confirmaciones por destinatario. Tests: `quote-api`, `quote-security`, `quote-form`. | ✅ | Llaves Turnstile reales + Upstash. |
| SPF / DKIM / DMARC | Solo guía: `docs/correo-spf-dkim-dmarc.md`. | ✅ docs · ⏳ | Registros DNS y verificación del dominio en Resend. |
| Aviso de privacidad y Términos | Estructura en `src/lib/legal.ts` con marcador visible `[PENDIENTE: abogado]` (10 por página); ambas páginas `noindex, follow` y fuera del sitemap. | ✅ estructura · ❌ texto | **Texto legal del abogado** (bloqueante, ver 3.b). |
| Banner de cookies y consentimiento | Consent Mode v2 (todo `denied` por defecto), banner SSR, preferencias reabribles desde el Footer, cookie `d1s_consent` versionada. Sin consentimiento: 0 requests a Google/Meta. | ✅ | Validar el copy del banner con el abogado (`ConsentBanner.tsx:35`). |
| 404 y páginas de error de marca | `not-found.tsx` (404 real, `noindex`, sin canonical), `error.tsx`, `global-error.tsx`. | ✅ | — |

### 1.2 Navegadores y dispositivos

| Navegador / dispositivo | Cómo | Estado |
| --- | --- | --- |
| Chrome desktop 1280×800 | Proyecto `desktop` (suite completa) | ✅ |
| Edge desktop 1280×800 | Proyecto `edge-desktop` (`channel: "msedge"`, Edge del sistema) — `e2e/launch-gate.spec.ts` | ✅ |
| Android (Chrome) | Proyecto `android-emulated` (`devices["Pixel 7"]`: viewport, UA, touch, DPR) + proyecto `mobile` 375×812 (suite completa) | ✅ emulado |
| iPhone (Safari) | Proyecto `iphone-emulated` (`devices["iPhone 13"]` sobre **Chromium**: viewport + UA + touch). **No es WebKit real.** | ✅ emulado · ⏳ real |
| Tablet 768×1024 | Proyecto `tablet` (suite completa) | ✅ |
| Safari macOS / iOS reales | Manual | ⏳ |

`launch-gate.spec.ts` en cada proyecto: las 12 rutas (home, `/cotizar`, `/equipo`, legales y los 7 casos generados desde `data.ts`) con 200, un `h1`, header/footer, sin overflow horizontal y sin errores JS no capturados; nav a `/equipo`; 404 de marca; botón de WhatsApp; y `/cotizar` de punta a punta contra la API real (modo fallback).

**Checklist manual en Safari real (iPhone + Mac)** — Pendiente humano:
1. Home: el hero se ve completo, el menú hamburguesa abre y cierra, los anclas Servicios / Portafolio / Nosotros llevan a su sección.
2. Banner de cookies: aparece en la primera visita, "Solo necesarias" lo cierra y no vuelve al recargar; "Preferencias de cookies" en el Footer lo reabre.
3. El botón de WhatsApp no tapa el banner ni el botón "Enviar solicitud"; al tocarlo abre WhatsApp con el mensaje precargado.
4. `/cotizar`: el teclado no tapa los campos, el widget de Turnstile carga (en producción), el `select` de presupuesto abre bien, los errores aparecen bajo cada campo.
5. Un caso de portafolio (Sunflower Garden): imágenes nítidas, timeline legible, "Visitar sitio real" abre en otra pestaña.
6. URL inventada → 404 de marca. Girar el teléfono a horizontal en home y `/cotizar`: sin scroll lateral.

### 1.3 `/cotizar`: correo, CRM y confirmación

| Escenario | Evidencia | Estado |
| --- | --- | --- |
| Flujo UI completo contra la API real sin llaves → 200 `{ ok: true, simulated: true }` y pantalla "¡Cotización enviada!" + aviso "Modo de prueba" | `launch-gate.spec.ts` › "/cotizar end to end against the real API" (6 proyectos) | ✅ |
| Rechazos: 400 (schema, honeypot, sin token, < 3 s, JSON roto, claves extra), 403 (cross-origin), 413 (tamaño), 415 (content type), 429 (6.ª petición/h/IP), 405 (GET) | `e2e/quote-api.spec.ts` | ✅ |
| UI: validación local, éxito y error con endpoint mockeado, reintento con la misma clave de idempotencia, 429 amable | `e2e/quote-form.spec.ts` | ✅ |
| `VERCEL_ENV=production` sin llaves → **503**, no finge éxito | Build + `next start` con `VERCEL_ENV=production`: `HTTP/1.1 503` `{"ok":false,"error":"service_unavailable","message":"El formulario no está disponible en este momento. Escríbenos por WhatsApp o redes sociales."}`; log `MISCONFIGURED` con `RESEND_API_KEY, QUOTE_FROM_EMAIL, QUOTE_TO_EMAIL, TURNSTILE_SECRET_KEY`. Unit: `launch-gate.spec.ts` › "fails closed" y "test secret is refused in production". | ✅ |
| Preview sin llaves → simulado (200) | Build con `VERCEL_ENV=preview` → 200 | ✅ |
| **3 envíos reales desde producción** (correo interno, contacto en GHL, confirmación al prospecto) | `docs/cotizar-backend.md` §6 | ⏳ |

### 1.4 Links rotos

`npm run qa:links -- --url http://localhost:3500` (nuevo `web/scripts/check-links.mjs`; parte del sitemap + crawl de links, imágenes, `srcset`, `link` y `og:image`; valida anclas `#id`):

- **Internos: 12 páginas, 193 assets, todos 200. 0 redirecciones internas, 0 anclas rotas.** ✅
- Rutas 404 / 301 cubiertas aparte (`not-found.spec.ts`, `redirects.spec.ts`).
- **Externos (12 únicos):**

| Link | Status | Dónde | Nota |
| --- | --- | --- | --- |
| `https://www.instagram.com/d1sruptivos` | 200 | Footer (todas) | ✅ |
| `https://www.behance.net/d1sruptivos` | 200 | Footer (todas) | ✅ |
| `https://www.facebook.com/share/1EjKLYHqsV/?mibextid=wwXIfr` | **400** (HEAD y GET, también con UA de Chrome) | Footer (todas) + JSON-LD `sameAs` | ⏳ Es un enlace de "compartir" de la app, no la URL de la página. Facebook suele responder 400 a clientes sin sesión, así que no se puede confirmar de forma automática. Abrirlo en un navegador con y sin sesión iniciada y, mejor, reemplazarlo por la URL canónica de la página (ya anotado en `src/lib/contact.ts:5` y `json-ld.tsx:180`). |
| `https://sunflowergarden.mx/` | 200 | `/portafolio/sunflower-garden` | ✅ |
| `https://wa.me/528135767473?text=…` (8 variantes: genérico + 7 casos) | 200 → `api.whatsapp.com/send/?phone=528135767473…` | Botón flotante | ✅ (falta confirmar que es el número de WhatsApp Business: `contact.ts:29`) |
| `mailto:d1sruptivos.int@gmail.com`, `tel:+528135767473` | no se solicitan | Footer | ⏳ Confirmar si el correo público seguirá siendo Gmail o uno del dominio. |

### 1.5 Placeholders y lorem ipsum

`npm run scan:placeholders -- --url http://localhost:3500` → 98 coincidencias (57 bloqueantes / 41 aceptables). Cero `lorem` y cero `tu-dominio` en `src/` y en el HTML. Barrido extra de correos y teléfonos de ejemplo en el HTML.

**Visible para el usuario, por página:**

| Página | Hallazgo | Clasificación | Justificación |
| --- | --- | --- | --- |
| `/equipo` | 6 tarjetas con `[PLACEHOLDER: foto]`, `[BIO PENDIENTE — …]`, `[PENDIENTE — opcional]` ×2 y `Alejo [APELLIDO PENDIENTE]` (`src/lib/data.ts:118-165`). La página está enlazada desde el Nav y el Footer **y es indexable** (sin `noindex`; solo está fuera del sitemap). | ❌ **Bloqueante** (contenido) | Texto de trabajo visible en una página principal del menú. |
| Los 7 casos `/portafolio/*` | Recuadros `[PLACEHOLDER: foto real de <cliente> — 2]` y `[PLACEHOLDER: <cliente> — 3/4/5]`: 4 por caso (2 en MTS Luxury Travels). Origen: `src/app/portafolio/[slug]/page.tsx:207, 247, 303, 382`. | ❌ **Bloqueante** (contenido) | Huecos de galería visibles en todos los casos. |
| `/aviso-de-privacidad`, `/terminos` | `[PENDIENTE: abogado]` ×10 en cada una. | ❌ **Bloqueante** (legal) | Sin aviso de privacidad válido no se deben recabar datos personales en `/cotizar` (LFPDPPP). La estructura es intencional; falta el texto. |
| Correo de confirmación al prospecto (no es página, pero lo recibe el cliente) | "Te contactamos en un plazo de **[PENDIENTE: SLA de respuesta]**" (`src/emails/QuoteConfirmationEmail.tsx:9, 33`). | ❌ **Bloqueante** (contenido) | Lo recibe cada prospecto real en cuanto se activen las llaves de Resend. |
| Home (Testimonios) | 3 testimonios (Sunflower Garden, Romero Flower Shop, MiLoveUp) en `src/components/Testimonials.tsx:3-19`: según `CLAUDE.md` son **borradores sin validar** y no tienen marcador `TODO(contenido)`. | ❌ **Bloqueante** (contenido) | Regla del proyecto: no publicar testimonios no validados. |
| `/cotizar` | `placeholder=` de inputs: "Tu nombre", "tu@email.com", "+52 33 0000 0000", etc. | Aceptable | Pistas de formato de UI, no contenido faltante (nota: la lada 33 es Guadalajara; la agencia es de Monterrey, 81). |
| Todas | "todo" / "Todo" | Aceptable | Palabra en español, no marcador. |
| Home, casos, 404, `/cotizar` | Ningún otro marcador. | ✅ | — |

**En código (no visibles), aceptables pero a cerrar:** `TODO(contenido)` en `data.ts:177, 256, 276, 305, 325, 345, 365` (alt de fotos), `contact.ts:5, 29, 34, 41` (dirección, número de WhatsApp Business, mensajes), `json-ld.tsx:11, 180`, `sitemap.ts:11, 16`, `aviso-de-privacidad/page.tsx:10`, `terminos/page.tsx:10`, `ConsentBanner.tsx:35` (TODO legal). En `QuoteInternalEmail.tsx:71, 77` hay `prueba@example.com` y un UUID de ceros: son `PreviewProps` de React Email, nunca se envían.

### 1.6 Banner de cookies, aviso de privacidad y 404

| Verificación | Evidencia | Estado |
| --- | --- | --- |
| Sin decisión: 0 requests a googletagmanager / google-analytics / connect.facebook.net / facebook.com/tr navegando home y `/cotizar`; Consent Mode `default` = todo denied y sin `update` | `consent.spec.ts` (3 viewports) | ✅ |
| Aceptar todo / Solo necesarias / Configurar / Esc / reapertura desde el Footer / versión vieja vuelve a preguntar | `consent.spec.ts` | ✅ |
| El link del banner llega a `/aviso-de-privacidad#cookies` y la sección `#cookies` existe y queda en pantalla | `launch-gate.spec.ts` (nuevo) | ✅ |
| Aviso y Términos con `noindex` mientras tengan `[PENDIENTE: abogado]` | `launch-gate.spec.ts` (nuevo) + `curl`: `<meta name="robots" content="noindex, follow">` | ✅ |
| Footer enlaza a ambas páginas legales | `launch-gate.spec.ts` (nuevo) | ✅ |
| 404 real (status 404, página de marca, `noindex`, sin canonical) | `not-found.spec.ts`, `seo.spec.ts`, `launch-gate.spec.ts` | ✅ |

### 1.7 Build, lint, audit y E2E

| Comando (en `web/`) | Resultado | Estado |
| --- | --- | --- |
| `npm ci` | OK, `found 0 vulnerabilities` | ✅ |
| `npm run lint` | sin salida (0 errores, 0 warnings) | ✅ |
| `npx tsc --noEmit` | sin errores | ✅ |
| `npm run build` | OK (tabla abajo). Único aviso: `NEXT_PUBLIC_SITE_URL is not set` (esperado en local). | ✅ |
| `npm audit --omit=dev` | `found 0 vulnerabilities` | ✅ |
| `npm audit` | `found 0 vulnerabilities` | ✅ |
| `E2E_PORT=3500 npm run test:e2e` (antes de mis cambios) | **357 passed, 246 skipped, 0 failed** (2.2 min) | ✅ |
| `E2E_PORT=3500 npm run test:e2e` (final, con los 3 proyectos nuevos) | **459 passed, 276 skipped, 0 failed** (2.5 min) | ✅ |

Los "skipped" son intencionales: tests de API, SEO y unitarios que corren una sola vez (proyecto `desktop`).

```
Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/quote
├ ○ /apple-icon
├ ○ /aviso-de-privacidad
├ ○ /cotizar
├ ○ /cotizar/opengraph-image
├ ○ /equipo
├   /icon/[__metadata_id__]
│ ├ ● /icon/32
│ ├ ● /icon/192
│ └ ● /icon/512
├ ○ /manifest.webmanifest
├ ○ /opengraph-image
├   /portafolio/[slug]
│ ├ ● /portafolio/sunflower-garden
│ ├ ● /portafolio/romero-flower
│ ├ ● /portafolio/mts-luxury-travels
│ └ ● [+4 more paths]
├   /portafolio/[slug]/opengraph-image
│ ├ ● /portafolio/sunflower-garden/opengraph-image
│ ├ ● /portafolio/romero-flower/opengraph-image
│ ├ ● /portafolio/mts-luxury-travels/opengraph-image
│ └ ● [+4 more paths]
├ ○ /robots.txt
├ ○ /sitemap.xml
└ ○ /terminos

○  (Static)   prerendered as static content
●  (SSG)      prerendered as static HTML (uses generateStaticParams)
ƒ  (Dynamic)  server-rendered on demand
```

### 1.8 Aprobación final

⏳ Armando (después del GO de `tech-lead`).

---

## 2. Verificaciones técnicas extra

### 2.1 Lighthouse móvil (Lighthouse 13, Chrome del sistema headless, `next start` sin variables; mediana de 3)

| Ruta | Perf (3 corridas) | A11y | Best practices | SEO* | LCP | TBT | CLS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 94 / 94 / 94 → **94** | 100 | 100 | 69* | 3.04 s | 26 ms | 0 |
| `/cotizar` | 94 / 94 / 94 → **94** | 100 | 100 | 69* | 3.01 s | 46 ms | 0 |
| `/equipo` | 96 / 96 / 96 → **96** | 100 | 100 | 69* | 2.74 s | 28 ms | 0 |
| `/portafolio/sunflower-garden` | 95 / 94 / 94 → **94** | 100 | 100 | 69* | 3.04 s | 26 ms | 0 |
| `/portafolio/comexi` | 96 / 96 / 96 → **96** | 100 | 100 | 69* | 2.75 s | 29 ms | 0 |

\* SEO 69 en el build local se debe **solo** a `is-crawlable`: fuera de Production `robots.txt` es `Disallow: /` a propósito. En el build con `VERCEL_ENV=production`: **SEO 100 y Best practices 100** en `/` y `/portafolio/comexi`.
Reportes HTML/JSON en `web/lighthouse/qa/` (ignorado por git): `<ruta>-<n>.report.html` y `prodmode-*.report.html`.

### 2.2 Headers de seguridad (`curl -I` en `/`, `/cotizar` y `/portafolio/sunflower-garden`)

Las 3 rutas responden: `Content-Security-Policy` (enforced; `default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `form-action 'self'`, terceros solo GTM/GA, Meta y Turnstile), `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` restrictiva y `Cross-Origin-Opener-Policy: same-origin`. **Sin `X-Powered-By`.** ✅ (además `e2e/security-headers.spec.ts`).

### 2.3 robots, sitemap y canonical

| Build | `robots.txt` | sitemap / canonical | Estado |
| --- | --- | --- | --- |
| `VERCEL_ENV=production` (sin `NEXT_PUBLIC_SITE_URL`) | `User-Agent: *` / `Allow: /` / `Sitemap: https://www.d1sruptivos.com/sitemap.xml` | 9 `<loc>` con `https://www.d1sruptivos.com` (home, `/cotizar`, 7 casos; sin legales ni `/equipo`). Canonical y `og:url` = `https://www.d1sruptivos.com[/ruta]` en `/`, `/cotizar`, `/portafolio/comexi`, `/equipo`. | ✅ |
| `VERCEL_ENV=preview` | `User-Agent: *` / `Disallow: /` | canonical = URL del preview | ✅ |
| Local (`next start`) | `Disallow: /` | `seo.spec.ts` | ✅ |

### 2.4 Secretos en `.next/static`

Grep de `RESEND_API_KEY`, `TURNSTILE_SECRET`, `UPSTASH_REDIS_REST_TOKEN`, `META_CAPI_ACCESS_TOKEN`, `GHL_WEBHOOK`, `SENTRY_AUTH`, `sntrys_`, `sk_live`, `-----BEGIN`, `re_<20+ chars>`, `api.resend.com`, `upstash.io` y del secreto de prueba de Turnstile: **0 coincidencias** (un solo falso positivo, `secure_connection_start` del SDK de Sentry). **0 archivos `.map`** en `.next/static`. ✅

### 2.5 Redirecciones 301 (`docs/redirecciones-301.md`)

Las 12 de la tabla responden **301** con el `Location` esperado y el destino da 200: `/home`, `/nosotros` → `/#nosotros`, `/servicios` → `/#servicios`, `/casos-de-%C3%A9xito` y `/casos-de-exito` → `/#portafolio`, `/contacto` y `/contact` → `/cotizar`, `/termsprivacy` → `/aviso-de-privacidad`, `/team` → `/equipo`, `/members`, `/photo-albums`, `/limones` → `/`. `/HOME` también da 301. ✅ (además `e2e/redirects.spec.ts`).
Nota: con barra final (`/contacto/`) hay 2 saltos: 308 → `/contacto` y luego 301 → `/cotizar` (no bloqueante).

### 2.6 Sin consentimiento, cero requests a Google y Meta

`consent.spec.ts` › "without a decision no analytics or Meta request is made" y "'Solo necesarias' … loads nothing", en móvil, tablet y desktop. ✅

### 2.7 Revisión visual (375 / 768 / 1280)

`npm run qa:screenshots -- --url http://localhost:3500` (nuevo `web/scripts/qa-screenshots.mjs`) → 19 capturas en `web/lighthouse/qa/screenshots/` (home, `/cotizar`, `/equipo`, 404, Sunflower Garden y COMEXI en los 3 anchos + home 375 con el banner). **0 desbordes horizontales** en las 18 combinaciones.

Hallazgos:
- `/equipo` (los 3 anchos): las 6 tarjetas muestran recuadros grises `[PLACEHOLDER: foto]` y bios `[BIO PENDIENTE …]`. Se ve claramente sin terminar (bloqueante de contenido, 1.5).
- Casos (los 3 anchos): galería con 3–4 recuadros grises `[PLACEHOLDER: …]`; en Sunflower Garden, junto a la foto real del oso de peluche (bloqueante de contenido, 1.5).
- Home 375 con el banner abierto: el botón flotante de WhatsApp sube por encima del banner y queda sobre el párrafo del hero (tapa algunas palabras mientras el banner está abierto). Desaparece al decidir. No bloqueante.
- Home, `/cotizar` y 404: sin texto cortado ni solapamientos; tipografía, grids y footer correctos en los 3 anchos.
- Nota del método: con `window.scrollTo` las secciones con `<Reveal>` se quedaban en blanco en la captura (no se disparaba el IntersectionObserver). Con la rueda del ratón todo aparece (28/28 `.reveal` visibles), así que es un artefacto de la captura, no un bug. El script ya usa la rueda.

---

## 3. Hallazgos clasificados

### (a) Bloqueantes de código

**Ninguno.** No hay bugs de código abiertos: build, lint, tipos, audit y 459 tests limpios.

Los placeholders visibles (1.5) son de contenido. Si Armando decide lanzar sin ese contenido, hay que hacer un cambio de código que hoy no está hecho (asignar a `frontend-engineer`):
- Casos: no pintar `PlaceholderPhoto` cuando falte la foto, en vez de mostrar el recuadro (`src/app/portafolio/[slug]/page.tsx:207, 247, 303, 382`).
- `/equipo`: o se oculta del Nav y del Footer con `noindex`, o se muestra solo nombre + rol sin las líneas `[PENDIENTE …]` (`src/app/equipo/page.tsx:47-60`, `src/lib/data.ts:118-165`).

### (b) Bloqueantes humanos

| # | Qué | Responsable |
| --- | --- | --- |
| H1 | DNS de `d1sruptivos.com` → Vercel (www primario, apex → www) y SSL activo. | Armando + infra-devops |
| H2 | Proyecto Vercel en plan Pro; variables de Production: `RESEND_API_KEY`, `QUOTE_FROM_EMAIL`, `QUOTE_TO_EMAIL`, `TURNSTILE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (sin estas `/cotizar` responde 503) y recomendadas: `GHL_WEBHOOK_URL`, `UPSTASH_REDIS_REST_URL/TOKEN`, `NEXT_PUBLIC_SITE_URL`. | Armando |
| H3 | Dominio verificado en Resend + SPF/DKIM/DMARC publicados (`docs/correo-spf-dkim-dmarc.md`). | Armando |
| H4 | 3 envíos reales desde producción (correo interno, contacto en GHL, confirmación) según `docs/cotizar-backend.md` §6. | Armando + backend-forms |
| H5 | **Texto legal** del Aviso de privacidad y los Términos (hoy `[PENDIENTE: abogado]` ×10 en cada uno) y validación del copy del banner de cookies. Después: quitar `noindex` y agregar ambas al sitemap. | Abogado + Armando |
| H6 | `/equipo`: fotos, apellido de Alejo y bios reales de las 6 personas (o la decisión de ocultar la página, ver (a)). | Armando + client-content-writer |
| H7 | Fotos de galería de los 7 casos (o la decisión de ocultar los huecos, ver (a)). | Armando |
| H8 | Validar con cada cliente los 3 testimonios de la home (Sunflower Garden, Romero Flower Shop, MiLoveUp) o retirarlos. | Armando |
| H9 | SLA de respuesta del correo de confirmación (`QuoteConfirmationEmail.tsx:9`). | Armando |
| H10 | Prueba en Safari real (iPhone y Mac) con el checklist de 1.2. | Armando / QA manual |
| H11 | Aprobación final. | Armando |

### (c) No bloqueantes (riesgos / mejoras)

1. El link de Facebook es un enlace de "compartir" (`/share/…`) que responde 400 a clientes automáticos; reemplazarlo por la URL canónica de la página (también en el JSON-LD `sameAs`).
2. Confirmar que `+52 81 3576 7473` es el WhatsApp Business y si el correo público seguirá siendo `d1sruptivos.int@gmail.com`.
3. Sin `GA4` / `Meta Pixel` / `CAPI` / `Sentry` configurados el sitio funciona sin medición ni monitoreo; conviene tenerlos el día 1 (Pendiente humano: cuentas e IDs).
4. Cifras del caso Sunflower Garden ($1.1–1.2 M MXN mensuales, +150 % anual, meta de $20 M MXN): confirmar que el cliente aprobó publicarlas.
5. LCP móvil de ~2.7–3.0 s con throttling de Lighthouse (performance 94–96, por arriba de la meta de 90).
6. Botón de WhatsApp sobre el texto del hero mientras el banner está abierto en 375 px (cosmético y temporal).
7. `/contacto/` (con barra final) redirige en 2 saltos (308 + 301).
8. El placeholder del teléfono en `/cotizar` usa la lada 33 (Guadalajara) y la agencia está en Monterrey (81).
9. `iphone-emulated` y `android-emulated` son emulación sobre Chrome: no detectan bugs propios de WebKit (de ahí H10).

---

## 4. Cómo reproducir (en `web/`, sin `web/.env.local`)

```bash
npm ci
npm run lint && npx tsc --noEmit && npm run build
npm audit --omit=dev && npm audit
E2E_PORT=3500 npm run test:e2e                      # 6 proyectos: mobile, tablet, desktop, edge-desktop, android-emulated, iphone-emulated

npm run build && npx next start -p 3500             # en otra terminal
npm run qa:links -- --url http://localhost:3500
npm run scan:placeholders -- --url http://localhost:3500
npm run qa:screenshots -- --url http://localhost:3500
curl -sI http://localhost:3500/ | grep -i -E "content-security|strict-transport|x-frame|x-powered"
npx -y lighthouse@13 http://localhost:3500/ --chrome-path="C:\Program Files\Google\Chrome\Application\chrome.exe" \
  --chrome-flags="--headless=new" --only-categories=performance,accessibility,best-practices,seo \
  --output=html --output-path=lighthouse/qa/home-1

# Modo producción (robots, sitemap, canonical y 503 sin llaves):
VERCEL_ENV=production npm run build && VERCEL_ENV=production npx next start -p 3600
curl -s http://localhost:3600/robots.txt
curl -s -X POST http://localhost:3600/api/quote -H "Content-Type: application/json" -d '{"name":"Prueba","company":"QA","email":"qa@example.com","phone":"+52 81 0000 0000","services":["Desarrollo web"],"budget":"","message":"Hola","idempotencyKey":"3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e","turnstileToken":"XXXX.DUMMY.TOKEN.XXXX","website":"","elapsedMs":9000}'
# -> 503 service_unavailable
```

---

## 5. Veredicto

```
Veredicto: NO-GO
Bloqueantes abiertos:
  (a) Código: ninguno.
  (b) Humanos: H1 DNS/SSL · H2 Vercel Pro + variables de Production (sin ellas /cotizar da 503) ·
      H3 Resend + SPF/DKIM/DMARC · H4 3 envíos reales · H5 texto legal del Aviso y los Términos
      ([PENDIENTE: abogado] visible) · H6 /equipo con placeholders visibles · H7 huecos
      [PLACEHOLDER] en la galería de los 7 casos · H8 testimonios de la home sin validar ·
      H9 "[PENDIENTE: SLA de respuesta]" en el correo al prospecto · H10 Safari real ·
      H11 aprobación de Armando.
  (H6 y H7 se pueden destrabar con un cambio de código de frontend-engineer si Armando
  decide lanzar sin ese contenido; ver 3.a.)
Evidencia: lint 0 · tsc 0 · build OK (32 páginas) · npm audit 0/0 · Playwright 459 passed,
  0 failed (6 proyectos, incl. Edge real y emulación Android/iPhone) · links internos 12 páginas +
  193 assets = 200, 0 anclas rotas · Lighthouse móvil (mediana de 3) perf 94–96, a11y 100, BP 100,
  SEO 100 en modo producción · headers CSP/HSTS/XFO/nosniff/Referrer/Permissions/COOP en 3 rutas,
  sin X-Powered-By · robots Allow + sitemap con www.d1sruptivos.com en production, Disallow en
  preview/local · 0 secretos y 0 .map en .next/static · 12/12 redirecciones 301 · 0 requests a
  Google/Meta sin consentimiento · 503 en production sin llaves · capturas 375/768/1280 sin overflow.
Riesgos aceptados (propuestos, los acepta tech-lead/Armando): link de Facebook tipo "share"
  (400 automático) · WhatsApp/correo público por confirmar · arrancar sin GA4/Meta/Sentry si las
  cuentas no están · LCP ~3 s simulado (perf ≥ 94) · solape temporal del botón de WhatsApp con el
  hero mientras está el banner (375 px) · doble salto en /contacto/ · iPhone/Android emulados, no
  reales.
```

En cuanto se cierren los bloqueantes humanos, el gate se vuelve a correr: `npm run test:e2e`, `qa:links` y `scan:placeholders` contra el deploy de producción, más la checklist de Safari y los 3 envíos reales. Si todo sale limpio, el veredicto pasa a GO.
