# Deploy en Hostinger (Node.js): producción y staging

Guía para quien tenga las cuentas de Hostinger y GitHub (Armando). Objetivo de la tarjeta:

> Un push a `main` publica en producción, un push a `develop` publica en staging, y el procedimiento de rollback está documentado y probado una vez.

El DNS y el SSL están en `docs/dominio-dns.md`. El rollback está en el `README.md` de la raíz. Vercel queda como **Plan B** (`docs/deploy-vercel.md`).

---

## 0. Cómo funciona (y por qué así)

El plan **Unlimited** de Hostinger (elegido el 2 dic 2026) incluye **Node.js Web Apps** (en hPanel aparecen como *Web Apps*). Según su documentación oficial (actualizada en sep 2026):

- **Next.js nativo:** Hostinger detecta Next.js, construye en su servidor (`npm ci` + `npm run build`) y arranca el servidor *standalone* por su cuenta. Agrega `output: "standalone"` antes del build (nosotros ya lo tenemos en `web/next.config.ts`, así que no cambia nada). Pide que `next.config` exporte un **objeto**, no una función (cumplido).
- **Deploy desde GitHub:** con la *Hostinger GitHub App* (repos privados incluidos). Cada push a la rama conectada dispara un build automático por webhook. Hay una rama por app.
- **Subcarpeta:** campo *Root directory* = `web` (nuestro `package.json` no está en la raíz del repo).
- **Variables de entorno:** en hPanel, se inyectan **en el build y en la ejecución**. Guardarlas **redespliega** la app.
- **Puerto / reinicio:** Hostinger asigna el puerto y arranca el proceso; si se cae, lo reinicia solo. Botón **Running → Restart** en el panel. Detrás hay un proxy web de Hostinger (un `.htaccess` generado en `public_html` que no se edita).
- **Logs:** *Deployments* (logs de build, últimos 10) y *Runtime Logs* (stdout/stderr del servidor, 5,000 líneas).
- **Inactividad:** la app se detiene sola tras un rato sin tráfico y arranca con la siguiente visita (primer request más lento).
- **Sin rollback por commit:** solo se conserva el build vivo. Un build que falla **no** reemplaza al que está en línea.

**Estrategia elegida: deploy nativo de Hostinger desde GitHub, con dos Web Apps** (producción ← `main`, staging ← `develop`). Es lo más simple y confiable: no hay que mantener secretos de despliegue en GitHub, ni subir artefactos, ni depender de la API de Hostinger. GitHub Actions solo **valida**:

- `.github/workflows/ci.yml`: en cada PR (también los de Dependabot) y en cada push a `develop`/`main` → `npm ci`, lint, build y E2E con Chrome. Protege la rama para que no se pueda mergear en rojo (paso 8).
- `.github/workflows/deploy-check.yml`: después de cada push a `main`/`develop` y cada 6 h revisa el sitio **en vivo** (robots.txt, `X-Robots-Tag`, redirecciones apex → www y http → https). Se activa con una variable (paso 7).

> Alternativa descartada: GitHub Action que compila y sube el build por la API de Hostinger (*Generate Upload URL* + *Start Node.js build*). Más piezas, un token de API con permisos amplios guardado en GitHub y Hostinger vuelve a compilar de todos modos. Solo tendría sentido si la integración con GitHub fallara.

---

## 1. Datos del proyecto

| Dato | Valor |
| --- | --- |
| Repositorio | `github.com/D1SOperaciones/d1sruptivos-web` (privado) |
| Rama de producción | `main` → `https://www.d1sruptivos.com` |
| Rama de staging | `develop` → `https://staging.d1sruptivos.com` |
| Root directory | **`web`** |
| Framework | Next.js 16 (preset **Next.js**, `app_type: next`) |
| Node.js | **24** (igual que `engines.node` en `web/package.json`; es lo único que ofrece hoy el selector de Hostinger. El CI también compila con Node 26 para cambiar en cuanto esté disponible) |
| Gestor de paquetes | npm (detectado por `web/package-lock.json`) |
| Build | script `build` (`npm run build` = `next build` + `postbuild` que copia `public/` y `.next/static` junto a `server.js`) |
| Output directory | `.next` |
| Entry file | vacío (Hostinger lo ignora para Next.js; arranca `.next/standalone/server.js`) |
| Imágenes | `sharp` (dependencia explícita, incluida en el build standalone) |

---

## 2. Crear la rama `develop` (una sola vez)

La rama todavía **no existe** en GitHub. Créala desde `main` cuando `main` ya tenga este trabajo:

```bash
git fetch origin
git switch -c develop origin/main
git push -u origin develop
```

O en GitHub: pestaña **Code** → selector de ramas → escribe `develop` → **Create branch develop from main**.

Flujo de trabajo: las ramas `feat/web-*` se mergean por PR a `develop` (se publica en staging), y cuando staging está validado se abre un PR `develop` → `main` (se publica en producción).

---

## 3. Crear la app de **producción** en hPanel

> Requisito: si `d1sruptivos.com` ya está agregado como sitio en el plan (p. ej. un WordPress de prueba), bórralo antes: el flujo de Node.js crea su propio espacio para el dominio.

1. hPanel → **Websites** → **Add Website** → **Node.js web app**.
2. **Import Git repository** → **Connect with GitHub**. Se abre GitHub para instalar la *Hostinger GitHub App*: elige la cuenta `D1SOperaciones` → **Only select repositories** → `d1sruptivos-web` → **Install**. (Solo se puede conectar una cuenta de GitHub a la vez.)
3. Elige el repo `d1sruptivos-web` → **Deploy**.
4. Dominio: **`d1sruptivos.com`** (el `www` va incluido; el código redirige el apex a `www` con 301).
5. Revisa los **deploy settings** que Hostinger rellena y deja exactamente:

   | Campo | Valor |
   | --- | --- |
   | Framework preset | **Next.js** |
   | Branch | **`main`** |
   | Root directory | **`web`** |
   | Node.js version | **24** |
   | Build command | **`npm run build`** (script `build`) |
   | Package manager | **npm** |
   | Output directory | **`.next`** |
   | Entry file | (vacío) |

6. En **Set environment variables** agrega las de la sección 5 (columna *Producción*) **antes** del primer deploy. Lo más rápido es **Import .env**: prepara en tu computadora un archivo `produccion.env` con `NOMBRE=valor` por línea, impórtalo y **bórralo** de tu computadora después (nunca al repo).
7. **Deploy**. Sigue el log en vivo. Debe terminar en *Completed* y mostrar la tabla de rutas de Next.js.
   - Si falla con un recuadro `DEPLOYMENT ENVIRONMENT PROBLEM`, falta o está mal `APP_ENV` / `NEXT_PUBLIC_SITE_URL` (ver sección 6). El sitio anterior sigue en línea.
8. Mientras el DNS no apunte a Hostinger, prueba la app con el **dominio temporal** que muestra hPanel (algo como `xxxx.hostingersite.com`), si lo ofrece. Ojo: con `APP_ENV=production` ese dominio no redirige; es solo para revisar.

## 4. Crear la app de **staging**

Repite la sección 3 con estos cambios:

| Campo | Valor |
| --- | --- |
| Dominio | **`staging.d1sruptivos.com`** |
| Branch | **`develop`** |
| Variables | columna *Staging* de la sección 5 (`APP_ENV=staging`) |

- Si hPanel no permite usar un subdominio como sitio nuevo, crea la app con un **subdominio gratis** `*.hostingersite.com` y pon esa URL en `NEXT_PUBLIC_SITE_URL` de staging (y en la variable `STAGING_URL` del paso 7). Anótalo en Trello.
- Necesitamos **2** Web Apps. El plan Unlimited incluye sitios ilimitados; si el panel no deja crear la segunda, revisar con Hostinger. **Pendiente humano.**
- Staging **nunca** se indexa: `robots.txt` bloquea todo y cada respuesta lleva `X-Robots-Tag: noindex, nofollow` (lo decide `APP_ENV=staging` en el build).

---

## 5. Variables de entorno (lista completa)

Fuente de verdad: `web/.env.example` (ahí está el detalle de cada una). En hPanel: sitio → **Environment variables** → **Add environment variable** o **Import .env**. Guardar redespliega la app.

- **Build** = se lee al compilar (cambiarla requiere redeploy; hPanel lo hace al guardar). **Runtime** = la lee el servidor en cada request.
- Las `NEXT_PUBLIC_*` son públicas (van al navegador). El resto son secretas: no las pegues en Trello, chats ni capturas.

| Variable | Producción | Staging | Cuándo | Secreta |
| --- | --- | --- | --- | --- |
| `APP_ENV` | `production` | `staging` | build + runtime | no |
| `NEXT_PUBLIC_APP_ENV` | **no la pongas** (se deriva de `APP_ENV`) | no | build | no |
| `NEXT_PUBLIC_SITE_URL` | `https://www.d1sruptivos.com` | `https://staging.d1sruptivos.com` | build + runtime | no |
| `GHL_PRIVATE_TOKEN` | token de la Private Integration de GHL | vacía u opcional* (crea contactos **reales**) | runtime | **sí** |
| `GHL_LOCATION_ID` | ID de la sub-cuenta (va con el token) | igual que el token* | runtime | no |
| `GHL_PIPELINE_ID` | ID del pipeline (va con el token) | igual que el token* | runtime | no |
| `GHL_PIPELINE_STAGE_ID` | ID de la etapa "Nuevo lead web" (va con el token) | igual que el token* | runtime | no |
| `GHL_WEBHOOK_URL` | URL del webhook "Lead web (webhook)" (plan B de la API) | vacía o un workflow de pruebas* | runtime | **sí** |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | servidor del correo de respaldo (Google: `smtp.gmail.com` / `465` / `true`; Hostinger: `smtp.hostinger.com` / `465` / `true`) | opcional* | runtime | no |
| `SMTP_USER` | buzón que envía el respaldo (p. ej. `avisos@d1sruptivos.com`) | opcional* | runtime | no |
| `SMTP_PASS` | contraseña de aplicación (Google) o del buzón (Hostinger) | opcional* | runtime | **sí** |
| `QUOTE_FALLBACK_FROM` | el **mismo** buzón de `SMTP_USER`, p. ej. `D1SRUPTIVOS Web <avisos@d1sruptivos.com>` | igual* | runtime | no |
| `QUOTE_TO_EMAIL` | buzón(es) del equipo que reciben el respaldo (separados por coma, máx. 10) | buzón de pruebas* | runtime | no |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | site key del widget | site key (widget con `staging.d1sruptivos.com`) | build | no |
| `TURNSTILE_SECRET_KEY` | secret del widget | secret del widget | runtime | **sí** |
| `TRUSTED_PROXY_HOPS` | `1` (solo proxy de Hostinger; `2` con la CDN de Hostinger), tras verificarlo (sección 10) | igual, verificado en staging | runtime | no |
| `UPSTASH_REDIS_REST_URL` | URL de Upstash | opcional | runtime | no |
| `UPSTASH_REDIS_REST_TOKEN` | token de Upstash | opcional | runtime | **sí** |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | `G-…` | **vacía** (no ensuciar GA) | build | no |
| `NEXT_PUBLIC_META_PIXEL_ID` | ID del pixel | **vacía** | build | no |
| `META_CAPI_ACCESS_TOKEN` | token de CAPI | vacía | runtime | **sí** |
| `META_TEST_EVENT_CODE` | vacía (solo en ventanas de prueba) | opcional | runtime | no |
| `META_CAPI_SEND_HASHED_PII` | vacía hasta aprobación legal | vacía | runtime | no |
| `NEXT_PUBLIC_SENTRY_DSN` | DSN de Sentry | el mismo (sale como `environment=staging`) | build + runtime | no |
| `SENTRY_AUTH_TOKEN` | token `sntrys_…` (scope `org:ci`) | el mismo | build | **sí** |
| `SENTRY_ORG` / `SENTRY_PROJECT` | slugs de Sentry | iguales | build | no |
| `CI` | `1` (solo si cargaste las 3 de Sentry: activa la subida de source maps) | `1` (idem) | build | no |
| `CSP_REPORT_ONLY` | vacía | vacía (o `true` mientras se valida un origen nuevo) | build | no |
| `SENTRY_DISABLE_SERVER` | **no la pongas** (solo pruebas) | no | runtime | no |

\* **Ojo con staging y el formulario.** Los entornos *deployed* (producción **y** staging) exigen al menos **un** canal real (API de GHL, webhook de GHL o SMTP) y un `TURNSTILE_SECRET_KEY` real: si a staging le faltan, `/cotizar` responde 503 en lugar de simular. Un token de GHL en staging crea contactos y oportunidades **reales** y dispara el workflow de confirmación al prospecto; para staging conviene el webhook de un workflow de pruebas, o solo SMTP hacia un buzón de pruebas. Canales y comportamiento por entorno: `docs/cotizar-backend.md` (secciones 2 a 5). La lista vigente siempre es `web/.env.example`.

**Guarda una copia** de las variables de cada entorno en el gestor de contraseñas del equipo: Hostinger no las incluye en sus respaldos.

---

## 6. Salvaguarda de `APP_ENV` (qué pasa si se olvida)

Sin `APP_ENV` el código asume `development`: `robots.txt` le diría a Google que no rastree el sitio. `/cotizar` **nunca** queda simulado en un servidor compilado (`next start` / standalone): si falta `APP_ENV` en build y runtime, o si el `APP_ENV` de runtime contradice al del build, el endpoint responde **503** y registra `[quote] MISCONFIGURED ... APP_ENV (...)` (`web/src/lib/quote/config.ts`, `deploymentEnvProblem`). Solo `next dev` o un servidor con `APP_ENV=development` explícito (local, CI, E2E) simulan. Para que el problema no pase en silencio hay tres capas más (`web/src/lib/deploy-env.ts`):

1. **Build (`next build`):** falla con un recuadro `[env] DEPLOYMENT ENVIRONMENT PROBLEM` si:
   - falta `APP_ENV` y el build tiene señales de ser un deploy (`NEXT_PUBLIC_SITE_URL` https pública, o secretos como `TURNSTILE_SECRET_KEY`, `SMTP_PASS`, `GHL_*`, `SENTRY_AUTH_TOKEN`…);
   - `APP_ENV` tiene un valor inválido, o contradice a `NEXT_PUBLIC_APP_ENV`;
   - `APP_ENV` es `production`/`staging` y `NEXT_PUBLIC_SITE_URL` falta, no es https, es localhost, o (en staging) apunta a producción.

   Como en Hostinger un build fallido no reemplaza al que está en línea, el error nunca llega a los visitantes. Un build local o de CI sin secretos solo muestra un aviso (`[env:warning]`).
2. **Arranque del servidor:** si un servidor de producción arranca sin entorno declarado, o con un `APP_ENV` distinto al del build, escribe un `ERROR` en **Runtime Logs** (y lo manda a Sentry si está configurado). No tumba el sitio. Además el build "hornea" su entorno (`NEXT_PUBLIC_APP_ENV`), así que si en runtime faltara `APP_ENV` se usa el del build.
3. **Deploy check en vivo** (`deploy-check.yml`, paso 7): comprueba en el sitio real que producción **permite** rastrear y que staging lo **bloquea**.

---

## 7. Verificar un deploy

Desde `web/` (Node 24):

```bash
node scripts/check-deploy.mjs production https://www.d1sruptivos.com
node scripts/check-deploy.mjs staging https://staging.d1sruptivos.com
```

Revisa: home 200, CSP de entorno desplegado, HSTS, `/cotizar` 200, robots.txt (permite en producción / bloquea en staging), `X-Robots-Tag` (solo staging), apex → www en un salto, http → https. Sale con código 1 si algo falla.

A mano:

```bash
curl -s https://www.d1sruptivos.com/robots.txt          # Allow: /  + Sitemap
curl -sI https://staging.d1sruptivos.com | grep -i x-robots-tag   # noindex, nofollow
curl -sI https://d1sruptivos.com/contacto               # 301 -> https://www.d1sruptivos.com/cotizar
curl -sI "https://www.d1sruptivos.com/_next/image?url=%2Fclients%2Fsunflower-garden%2Fphoto.jpg&w=640&q=75" -H "Accept: image/avif,image/webp"
# content-type: image/avif (si sale image/jpeg, sharp no cargó: revisar Runtime Logs)
```

**Activar el deploy check automático** (cuando producción y staging ya respondan en sus dominios): GitHub → repo → **Settings → Secrets and variables → Actions → Variables → New repository variable** → `DEPLOY_CHECK_ENABLED` = `true`. Opcionales: `PRODUCTION_URL`, `STAGING_URL` si cambian los dominios. Si falla, GitHub avisa por correo; la causa casi siempre es una variable en hPanel.

## 8. Proteger las ramas en GitHub (recomendado)

GitHub → **Settings → Branches → Add branch ruleset** (o *branch protection rule*) para `main` y `develop`:

- **Require a pull request before merging**.
- **Require status checks to pass** → `Lint, build and E2E` (aparece después de la primera corrida de `ci.yml`).
- **Block force pushes**.

Así nada llega a Hostinger sin pasar CI.

## 9. Operación diaria

- **Logs del build:** sitio → **Deployments** → clic en el deploy.
- **Logs del servidor:** sitio → **Runtime Logs** (filtra por `ERROR`; busca `[env]`, `[quote]`, `[site]`).
- **Reiniciar:** en el dashboard, clic en el badge **Running** → **Restart**. No cambia el código.
- **Redeploy sin cambios de código** (p. ej. tras cambiar una variable `NEXT_PUBLIC_*`): guardar variables ya redespliega; si no, **Deployments → Redeploy → Save and redeploy**.
- **CDN de Hostinger:** sitio → **Performance → CDN**. Cachea solo archivos estáticos (imágenes, CSS, JS, fuentes); el HTML y `/api/*` siempre van al servidor. Tras activarlo, vuelve a probar el formulario y revisa la sección 10 (IP real). Si se purga, no hay que redesplegar.
- **Escaneo de vulnerabilidades:** Hostinger puede abrir PRs automáticos de dependencias; trátalos como los de Dependabot (pasan por CI y se revisan).
- **Respaldos:** ver `README.md` → Rollback.
- **Build: "node process exited before we could connect to it":** Turbopack corre loaders de webpack (el `valueInjectionLoader` de Sentry en `instrumentation*.ts`) y PostCSS (Tailwind) en Node. Por defecto abre procesos hijos y les habla por sockets locales; el hosting compartido los mata y el build falla con `Reading source code for parsing failed … creating new process`. Por eso `web/next.config.ts` fija `experimental.turbopackPluginRuntimeStrategy: "workerThreads"` (mismo trabajo en hilos dentro del proceso del build). En ese modo Turbopack puede cruzar tareas entre tipos de worker (en CI: PostCSS recibió `instrumentation.ts`), así que `moveSentryLoadersToEnv` (`web/src/lib/monitoring/sentry-build.ts`) quita los loaders de Sentry y pasa sus valores (ruta del túnel `/monitoring`, manifiesto de rutas) por `env`; solo queda el worker de PostCSS. **No quitar ninguna de las dos cosas.** Si el error reaparece tras actualizar Next.js, revisar que la opción siga existiendo en `node_modules/next/dist/server/config-shared.d.ts`.

## 10. IP real del visitante (rate limit de `/cotizar`)

En Hostinger la app no recibe la conexión del visitante: recibe la del proxy web de Hostinger (y, con la CDN activa, antes pasa por la CDN). Next.js pasa `X-Forwarded-For` tal como llega y solo lo rellena con la IP del socket si viene vacío. Hostinger **no documenta** qué cabeceras pone su proxy/CDN, así que:

- **No confiar en `X-Real-IP` ni en la primera IP de `X-Forwarded-For`**: el visitante puede mandarlas falsas y saltarse el límite de 5 envíos/hora.
- Cada proxy **agrega al final** de `X-Forwarded-For` la IP desde la que recibió la conexión. La IP confiable es la que está en la posición `N` contando **desde el final**, donde `N` = número de proxies de Hostinger delante de la app (1 sin CDN; probablemente 2 con CDN).
- **Verificación en staging** (una vez, y otra si se activa la CDN): desplegar temporalmente un log de `x-forwarded-for`, `x-real-ip`, `forwarded`, `x-forwarded-proto` y `cf-connecting-ip` en `/api/quote`, y llamar:

  ```bash
  curl -s -X POST https://staging.d1sruptivos.com/api/quote -H "X-Forwarded-For: 1.2.3.4" -H "X-Real-IP: 5.6.7.8" -d '{}'
  ```

  Comparar con tu IP pública real (<https://ifconfig.me>). La IP real debe aparecer al final de la cadena y `1.2.3.4` al principio; si `X-Real-IP` sigue siendo `5.6.7.8`, Hostinger no la sobrescribe y **no** se puede usar.

`getClientIp` (`web/src/lib/quote/rate-limit.ts`) ya implementa esto: ignora `X-Real-IP` y toma la entrada `N` desde el final de `X-Forwarded-For`, con `N` = variable de servidor `TRUSTED_PROXY_HOPS` (1 por defecto). Si la verificación muestra otra cosa, ajustar esa variable en hPanel (no requiere cambiar código).

Detalles: `TRUSTED_PROXY_HOPS` solo acepta un entero de 1 a 5 (otro valor → 1 y un aviso en el log). La entrada elegida debe ser una IP válida (se quitan puerto, corchetes IPv6 y `::ffff:`); si no lo es, la IP queda como `unknown` (todos esos envíos comparten un mismo cupo) y en production/staging se registra `[quote] client IP unavailable`. Si ese aviso aparece en Runtime Logs, el valor de `TRUSTED_PROXY_HOPS` está mal o el proxy dejó de mandar `X-Forwarded-For`. Las IPv6 se limitan por bloque `/64`. La misma IP va a Turnstile (`remoteip`) y a Meta CAPI (`client_ip_address`).

### Verificar el chequeo de origen (`/api/quote`)

El servidor rechaza con 403 un `Origin` que no sea el sitio. Acepta el host público aunque el proxy reescriba `Host`, pero confirmarlo una vez en staging (y otra si se activa la CDN):

```bash
curl -s -X POST https://staging.d1sruptivos.com/api/quote -H "Origin: https://staging.d1sruptivos.com" -H "Content-Type: application/json" -d '{}'
```

Debe responder **400** (`validation_failed`), no 403. Y con un origen ajeno debe responder 403:

```bash
curl -s -X POST https://staging.d1sruptivos.com/api/quote -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{}'
```

Si el primero da 403, revisar que `NEXT_PUBLIC_SITE_URL` de esa app sea exactamente el dominio con el que se abre el sitio.

## 11. Plan B: Vercel

`docs/deploy-vercel.md` sigue siendo válido. El código entiende `VERCEL_ENV` como respaldo de `APP_ENV` (`production` → production, `preview` → staging), así que el mismo repo funciona allí sin cambios.
