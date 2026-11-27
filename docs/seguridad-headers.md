# Encabezados HTTP de seguridad y dependencias

Responsable: security-engineer. Código: `web/src/lib/security-headers.ts` (política) y `web/next.config.ts` (`async headers()` + `poweredByHeader: false`). Prueba: `web/e2e/security-headers.spec.ts`.

## Resumen

| Header | Valor | Notas |
| --- | --- | --- |
| `Content-Security-Policy` | ver abajo | Estática, sin nonce. Modo enforce (Report-Only con `CSP_REPORT_ONLY=true`). |
| `Strict-Transport-Security` | `max-age=63072000; includeSubDomains` | Sin `preload` hasta confirmar el dominio (ver "HSTS preload"). Los navegadores lo ignoran en http (localhost). |
| `X-Frame-Options` | `DENY` | Gemelo legacy de `frame-ancestors 'none'`. |
| `X-Content-Type-Options` | `nosniff` | |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | GA4 y Meta reciben solo el origen en peticiones cross-origin. |
| `Permissions-Policy` | `accelerometer=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), hid=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()` | Solo nombres que Chrome reconoce (uno desconocido ensucia la consola). `autoplay` no se restringe para no bloquear un video futuro. |
| `Cross-Origin-Opener-Policy` | `same-origin` | Los enlaces externos (wa.me, redes) ya abren con `rel="noopener"`; ningún flujo usa `window.opener`. Turnstile es iframe, no popup. |
| `X-Powered-By` | (eliminado) | `poweredByHeader: false`. |

Se aplican a todas las rutas (`source: "/:path*"`): páginas, `/api/quote`, `robots.txt`, `sitemap.xml`, imágenes OG, 404.

## Decisión de CSP: estática con `'unsafe-inline'` en `script-src`, estricta en lo demás

### Opciones evaluadas (guía `node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`)

1. **Nonce por request (proxy).** La guía es explícita: "you **must use dynamic rendering** to add nonces"; "Static optimization and ISR are disabled", "Pages cannot be cached by CDNs", "PPR is incompatible". Hoy todas las páginas son ○/● (prerender estático: en Hostinger el servidor Node lo entrega ya generado, sin renderizar por visita; en Vercel, plan B, sale de su CDN con `x-nextjs-cache: HIT`). Con nonce pasarían a ƒ: cada visita renderiza en el servidor, sube el TTFB (sobre todo en frío) y se arriesga la meta de Lighthouse móvil ≥ 90. **Descartada.**
2. **SRI experimental (`experimental.sri`).** La guía la presenta como alternativa estática. Experimento hecho en esta rama (build con `experimental: { sri: { algorithm: "sha256" } }`, HTML de `/`):

   ```
   1 <script id="consent-mode-default">            <- inline, sin hash
   4 <script src=… async="" integrity=…>
   5 <script src=… async="">                       <- externos SIN integrity
   1 <script src=… integrity=… id="_R_" async="">
   1 <script src=… integrity=… noModule="">
   1 <script type="application/ld+json">           <- datos, no se ejecuta
   6 <script>                                      <- inline: self.__next_f.push(...) (RSC)
   ```

   SRI solo agrega `integrity` a parte de los scripts externos. Los 7 scripts inline (6 del payload RSC + Consent Mode) siguen sin hash ni nonce: con `script-src 'self'` sin `'unsafe-inline'` la hidratación y el Consent Mode se bloquean. Además, en CSP2+ la presencia de un hash o nonce hace que el navegador **ignore** `'unsafe-inline'`, así que no se puede mezclar "hash para Consent Mode + unsafe-inline para el resto". Los hashes de los scripts RSC cambian por página y por build, y un header estático de `next.config` no puede calcularlos. **Descartada** (y es experimental).
3. **CSP estática sin nonce** (sección "Without Nonces" de la guía): `script-src 'self' 'unsafe-inline'` + la lista explícita de hosts de terceros, y todo lo demás cerrado. **Elegida.**

### Impacto medido en el build

Tabla de rutas antes (base `phase/fase-3`) y después: **idéntica**, ninguna ruta cambió de ○/● a ƒ.

```
┌ ○ /
├ ○ /_not-found
├ ƒ /api/quote
├ ○ /apple-icon
├ ○ /aviso-de-privacidad
├ ○ /cotizar
├ ○ /cotizar/opengraph-image
├ ○ /equipo
├   /icon/[__metadata_id__]   (● /icon/32, /icon/192, /icon/512)
├ ○ /manifest.webmanifest
├ ○ /opengraph-image
├   /portafolio/[slug]        (● 7 casos)
├   /portafolio/[slug]/opengraph-image (● 7)
├ ○ /robots.txt
├ ○ /sitemap.xml
└ ○ /terminos
```

### Qué protege y qué no

- `'unsafe-inline'` en `script-src` significa que, **si** apareciera una inyección de HTML, un `<script>` inline o un `onerror=` se ejecutarían. La mitigación real contra XSS es que React escapa todo y no hay HTML de usuario en el sitio (el único `dangerouslySetInnerHTML` es contenido nuestro: Consent Mode y JSON-LD, este último escapado por `serializeJsonLd`, cubierto por `e2e/seo.spec.ts`).
- Lo que sí garantiza la CSP: scripts externos solo de nuestro origen y de 3 proveedores; `connect-src` cerrado (un script inyectado no puede exfiltrar a un dominio arbitrario con fetch/XHR/beacon); sin `eval` (`'unsafe-eval'` solo en `next dev`); `object-src 'none'`; `base-uri 'self'` (sin secuestro de `<base>`); `form-action 'self'` (no se pueden redirigir formularios); `frame-ancestors 'none'` (clickjacking); `frame-src` solo Turnstile.
- **Reevaluar** si el sitio pasa a manejar sesiones/datos sensibles o contenido de usuario: entonces conviene nonce (+ `'strict-dynamic'`) aceptando el render dinámico, o seguir la evolución de `experimental.sri` por si llega a cubrir scripts inline.

### Política (producción, `next start` local)

```
default-src 'self';
script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://connect.facebook.net https://challenges.cloudflare.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com https://www.facebook.com;
font-src 'self';
connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://*.g.doubleclick.net https://www.google.com https://www.facebook.com https://connect.facebook.net;
frame-src https://challenges.cloudflare.com;
worker-src 'self' blob:;
manifest-src 'self'; media-src 'self';
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

En los entornos desplegados (`APP_ENV=production` o `staging` en Hostinger; en Vercel, `VERCEL=1`) se agrega `upgrade-insecure-requests` (en localhost por http rompería los recursos). Staging además envía `X-Robots-Tag: noindex, nofollow` en todas las rutas (`web/next.config.ts`). Solo en un Preview de Vercel (`VERCEL_ENV=preview`, plan B) se agregan los orígenes de la Vercel Toolbar (`vercel.live`, `wss://ws-us3.pusher.com`, `vercel.com`, `assets.vercel.com`). En `next dev` se agrega `'unsafe-eval'` (lo exige React para depurar).

### Orígenes por proveedor (verificados en el código)

| Proveedor | Dónde se carga | Directivas |
| --- | --- | --- |
| GA4 (gtag.js) | `components/analytics/GoogleAnalytics.tsx`, solo con consentimiento de analítica | `script-src www.googletagmanager.com`; `connect-src`/`img-src` `*.google-analytics.com` (incluye `region1.`), `*.analytics.google.com`, `*.googletagmanager.com`; `*.g.doubleclick.net` y `www.google.com` para Google Signals / pings de Consent Mode |
| Meta Pixel | `components/analytics/MetaPixel.tsx` + `lib/analytics/meta-pixel.ts`, solo con consentimiento de marketing | `script-src connect.facebook.net` (fbevents.js y `signals/config/<id>`); `connect-src` `www.facebook.com`, `connect.facebook.net`; `img-src www.facebook.com` (`/tr`) |
| Cloudflare Turnstile | `app/cotizar/TurnstileWidget.tsx` (solo `/cotizar`) | `script-src` y `frame-src` `challenges.cloudflare.com`. La verificación (`siteverify`) es de servidor. |
| Consent Mode v2 | `components/consent/ConsentModeDefault.tsx` (inline en `<head>`) | `'unsafe-inline'` |
| next/font, next/image | mismo origen (fuentes autoalojadas, `/_next/image`) | `'self'`, `data:`, `blob:` |
| Sentry | `tunnelRoute: "/monitoring"` (infra-devops) | mismo origen → `connect-src 'self'`. Si se activa Session Replay, ya está `worker-src 'self' blob:`. |
| GoHighLevel, SMTP, Upstash, Meta CAPI, Turnstile siteverify | llamadas **de servidor** desde `/api/quote` | No van en la CSP. |

### Hallazgo corregido: sonda de `eval` de Zod

Zod 4 prueba `new Function("")` para su JIT; aunque atrapa el error, el navegador registra una violación de `script-src` (`'unsafe-eval'`) en `/cotizar`. Se desactivó con `z.config({ jitless: true })` en `web/src/lib/quote-schema.ts` (el propio Zod lo documenta para CSP estrictas). Impacto de rendimiento despreciable para un formulario de 7 campos.

## Report-Only → enforce

1. Validación: build con `CSP_REPORT_ONLY=true` (header `Content-Security-Policy-Report-Only`) y `CSP_REPORT_ONLY=true E2E_PORT=3400 npx playwright test e2e/security-headers.spec.ts` contra ese build. Así se detectó la sonda de Zod; tras corregirla, 0 violaciones.
2. Enforce (default actual): `E2E_PORT=3400 npm run test:e2e` completo en verde con la CSP aplicada.
3. Para agregar un proveedor nuevo: añadir su origen en `security-headers.ts`, desplegarlo en staging con `CSP_REPORT_ONLY=true` (hPanel), revisar la consola ("[Report Only] Refused to…") y pasar a enforce quitando la variable. `CSP_REPORT_ONLY` se lee al cargar la config (build): cambiarla requiere redeploy.

**Mejora pendiente (no trivial hoy):** recolectar violaciones reales con `report-to`/`report-uri`. El tunnel de Sentry (`/monitoring`) acepta envelopes del SDK, no reportes CSP; Sentry ofrece un endpoint propio de "Security Header Reports" (`https://oXXX.ingest.sentry.io/api/<project>/security/?sentry_key=…`) que requiere el DSN y agregar ese host a la política. Hacerlo cuando infra-devops tenga el proyecto de Sentry creado.

## HSTS preload

No se incluye `preload`. Requisitos antes de activarlo: dominio definitivo en producción (Hostinger), **todos** los subdominios de `d1sruptivos.com` sirviendo HTTPS (incluidos los de correo/CRM: p. ej. el CNAME de seguimiento de clics de GoHighLevel `email.envios.d1sruptivos.com`, ver `docs/correo-spf-dkim-dmarc.md`), y registro en hstspreload.org. Es difícil de revertir (meses). Decisión de Armando con infra-devops.

## Verificación

- `web/e2e/security-headers.spec.ts`:
  - 12 rutas (páginas, 404, `/api/quote`, robots, sitemap, manifest, OG) devuelven todos los headers, uno solo de los dos headers de CSP y sin `X-Powered-By`.
  - La CSP no tiene `'unsafe-eval'` ni comodín `*` y mantiene `default-src`/`object-src`/`base-uri`/`form-action`/`frame-ancestors`/`frame-src` estrictos.
  - Control: el detector registra una violación provocada (para que "cero violaciones" signifique algo).
  - Cero violaciones (`securitypolicyviolation` del documento principal + mensajes CSP en consola) en `/`, `/cotizar` con el **widget real de Turnstile** (sitekey de prueba de Cloudflare, requiere red) y un caso, **sin consentimiento** y **tras "Aceptar todo"**. Con consentimiento, gtag.js y fbevents.js se sustituyen por stubs que llaman a los mismos endpoints reales (`region1.google-analytics.com/g/collect`, `sendBeacon`, `googletagmanager.com/td`, `facebook.com/tr` por imagen y fetch, `connect.facebook.net/signals/config`); Playwright los intercepta, nada sale a Google/Meta.
- `curl -I` contra `next start`: ver el reporte de la tarjeta.
- securityheaders.com: estimación **A** (todos los headers presentes; la advertencia de `'unsafe-inline'` en `script-src` impide A+). La nota real se toma tras el deploy (Pendiente humano).

## Dependencias

- `npm audit --omit=dev`: 0 vulnerabilidades (Next 16.3.8 ya incluía los parches).
- `npm audit` completo: había 1 high en `brace-expansion` (dev, vía ESLint/typescript-estree, DoS por expansión cuadrática y recursión sin límite: GHSA-q2hr-2g5m-vwhr, GHSA-qhr7-859c-m2p7, GHSA-6j4f-fj2g-mc7p); corregido con `npm audit fix` sin `--force` (1.1.18 → 1.1.21 y 5.0.9 → 5.0.12). Resultado: 0.
- `.github/dependabot.yml`: npm en `/web` semanal (lunes 09:00 CDMX) agrupando minor/patch en un PR y los parches de seguridad en otro; majors como PRs individuales. github-actions mensual. **No hay workflows de CI todavía**: Dependabot abrirá PRs pero nada correrá `lint`/`build`/E2E automáticamente sobre ellos; conviene un workflow mínimo (infra-devops). Las alertas y security updates se activan en GitHub → Settings → Code security (Pendiente humano).

### Revisión Fase 6 (Hostinger + GHL API v2)

- `npm audit --omit=dev`: 0 vulnerabilidades. `npm audit` completo: 5 high en la cadena **solo de desarrollo** `braces` → `micromatch` → `fast-glob` → `@next/eslint-plugin-next` → `eslint-config-next` (GHSA-vfj7-8cjw-p6xm, DoS por patrones anidados). No tiene arreglo sin `--force` (que bajaría `eslint-config-next` a 14.x, incompatible con Next 16). Riesgo aceptado: solo corre en lint local/CI con patrones del propio repo; no llega al servidor ni al bundle. Dependabot lo cerrará cuando `eslint-config-next` publique la versión corregida.
- Ya hay CI (`.github/workflows/ci.yml`): lint, build y E2E en cada PR (incluidos los de Dependabot) **sin secretos**, con `pull_request` (no `pull_request_target`) y `permissions: contents: read`. Acciones fijadas a SHA de commit con comentario de versión y `persist-credentials: false`; Dependabot (`github-actions`) actualiza ambos.
- Headers verificados en el servidor **standalone** (`node .next/standalone/server.js`, build `APP_ENV=staging`): CSP con `upgrade-insecure-requests`, HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP y `X-Robots-Tag: noindex, nofollow` en páginas, `/api/quote`, 404 y `/_next/static`. Sin `X-Powered-By`.
- Redirección por host (`web/src/lib/host-redirects.ts`): el destino es fijo (`https://www.d1sruptivos.com`), así que un `Host` o `X-Forwarded-Host` arbitrario no produce un open redirect; con otro host las reglas legacy responden rutas relativas (`/cotizar`) y `//evil.example` se normaliza a una ruta local.
