# Plan B: deploy en Vercel (Git + Vercel + variables de entorno)

> **PLAN B. El hosting decidido es Hostinger (Node.js):** [`docs/deploy-hostinger.md`](deploy-hostinger.md). Esta guía se conserva por si hubiera que mover el sitio a Vercel. El código sigue siendo compatible: si no hay `APP_ENV`, usa `VERCEL_ENV` (`production` → producción, `preview` → staging). `output: "standalone"` y el paso `postbuild` no hacen falta en Vercel, pero tampoco deberían estorbar (verificar en el primer deploy si se activa este plan). Lo más limpio es declarar igualmente `APP_ENV` en cada entorno de Vercel. Si se usa, revisar también la sección de dominio, que ahora describe Hostinger (`docs/dominio-dns.md`; la versión para Vercel está en el historial de Git de ese archivo).

Guía para quien tenga la cuenta de Vercel (Armando). Objetivo de la tarjeta:

> Un push a `main` publica el sitio automáticamente y cada rama genera su URL de preview.

Tiempo estimado: 15-20 minutos. No requiere tocar DNS (eso es `docs/dominio-dns.md`, el día del lanzamiento).

---

## 0. Datos del proyecto

| Dato | Valor |
| --- | --- |
| Repositorio | `github.com/D1SOperaciones/d1sruptivos-web` (privado) |
| Rama de producción | `main` |
| Root Directory | **`web`** (la app NO está en la raíz del repo) |
| Framework | Next.js 16.3.4 (Vercel lo detecta solo) |
| Node.js | 24.x (fijado en `web/package.json` → `engines.node`) |
| Gestor de paquetes | npm (Vercel lo detecta por `web/package-lock.json` y usa `npm ci`/`npm install`) |
| Dominio canónico | `https://www.d1sruptivos.com` (se conecta en la tarjeta de dominio) |

### Plan de Vercel

- El plan **Hobby es solo para uso personal / no comercial**. El sitio de una agencia es uso comercial, así que corresponde **Pro**. Confirma el plan antes de importar. **Pendiente humano.**
- El repo es privado y pertenece a la cuenta personal de GitHub `D1SOperaciones` (no es una organización); la integración de GitHub de Vercel debe tener acceso a ese repo (paso 1).

---

## 1. Conectar GitHub con Vercel

1. Entra a <https://vercel.com/dashboard> con la cuenta del equipo D1SRUPTIVOS.
2. **Add New… → Project**.
3. En "Import Git Repository", si no aparece `d1sruptivos-web`: **Adjust GitHub App Permissions** → elige la cuenta `D1SOperaciones` → *Only select repositories* → marca `d1sruptivos-web` → **Save**.
   - Debes hacerlo con la sesión de GitHub `D1SOperaciones` (dueña del repo).
4. Vuelve a Vercel; el repo ya aparece. Pulsa **Import**.

## 2. Configurar el proyecto (pantalla "Configure Project")

| Campo | Qué poner |
| --- | --- |
| Project Name | `d1sruptivos-web` |
| Framework Preset | **Next.js** (debe salir automático; si no, selecciónalo) |
| Root Directory | Pulsa **Edit** → elige la carpeta **`web`** → Continue |
| Build Command | Dejar por defecto (`next build`) |
| Output Directory | Dejar por defecto (Next.js lo gestiona) |
| Install Command | Dejar por defecto |
| Environment Variables | Ver paso 4 (puedes agregarlas aquí o después) |

Pulsa **Deploy**. Este primer deploy queda como Production (de `main`).

> Si el Root Directory se queda en la raíz, el build falla con "No Next.js version detected" o similar, porque en la raíz no hay `package.json`. Se corrige en Settings → Build and Deployment → Root Directory = `web` y redeploy.

## 3. Revisar ajustes después del primer deploy

En **Project → Settings**:

1. **Build and Deployment**
   - Root Directory: `web`.
   - Node.js Version: 24.x. (Aunque aquí diga otra, `engines.node: "24.x"` en `web/package.json` tiene prioridad.)
2. **Git**
   - Production Branch: `main`.
   - Con esto, cualquier push o merge a `main` publica en producción, y **cualquier otra rama o PR genera un Preview Deployment** con su propia URL (comportamiento por defecto de Vercel; no hay que activar nada).
   - Vercel deja un comentario en cada PR con el link del preview.
3. **Deployment Protection**
   - Deja **Vercel Authentication** activado para *Preview* (es el valor por defecto): los previews solo los ve quien tenga acceso al equipo de Vercel. Producción queda pública.
   - Si se necesita compartir un preview con un cliente, usar "Share" desde el deployment (link temporal) en lugar de desactivar la protección.
4. **Environment Variables** → marcar **Automatically expose System Environment Variables** (viene activado por defecto). El código usa `VERCEL_ENV` y `VERCEL_URL` como respaldo para calcular la URL del sitio.
5. **Functions → Region** (opcional): el sitio es casi todo estático y se sirve desde la CDN global. Las funciones (formulario `/cotizar` cuando exista backend) corren por defecto en `iad1` (Washington D. C.), que tiene buena latencia hacia México. No hace falta cambiarlo.

## 4. Variables de entorno por entorno

Fuente de verdad: **`web/.env.example`** (cada variable indica si es pública o de servidor, en qué entorno va y quién la provee).

Dónde: **Project → Settings → Environment Variables → Add**. Para cada variable eliges uno o varios entornos:

- **Production**: deploys de `main`.
- **Preview**: deploys de cualquier otra rama / PR.
- **Development**: lo que baja `vercel env pull` para trabajar en local.

Variables actuales:

| Variable | Valor | Production | Preview | Development | Tipo |
| --- | --- | --- | --- | --- | --- |
| `APP_ENV` | `production` | Sí | — | No | Servidor (también en build) |
| `APP_ENV` | `staging` | No | Sí | No | Servidor (también en build) |
| `NEXT_PUBLIC_SITE_URL` | `https://www.d1sruptivos.com` | Sí | No | No | Pública |
| `NEXT_PUBLIC_SITE_URL` | `https://staging.d1sruptivos.com` | No | Sí | No | Pública |

> **Sin `NEXT_PUBLIC_SITE_URL` en Preview el build falla** (`APP_ENV=staging` la exige: `[env] DEPLOYMENT ENVIRONMENT PROBLEM`). El valor de Preview es la URL de staging documentada, no la del preview: solo alimenta canonical / Open Graph, y los previews llevan `noindex`. Verificado con `APP_ENV=staging npx next build` (falla sin la variable, pasa con ella).

Las secciones reservadas de `.env.example` (correo, CRM, antispam, analítica, Sentry) se llenarán cuando los demás agentes implementen esas funciones; cada una traerá sus valores e instrucciones.

### Regla de oro: nada secreto con `NEXT_PUBLIC_`

- Todo lo que empieza con `NEXT_PUBLIC_` **se incrusta en el JavaScript que descarga el navegador** al hacer el build. Cualquiera puede leerlo con "Ver código fuente".
- Llaves de API, tokens, contraseñas y webhooks privados van **sin** ese prefijo; así solo existen en el servidor.
- En Vercel, marca las llaves secretas como **Sensitive** al crearlas (no se pueden volver a leer desde el dashboard).
- Cambiar una variable `NEXT_PUBLIC_*` **requiere un nuevo deploy** (Deployments → ⋯ → Redeploy) para que se aplique.

### Trabajar en local con las mismas variables (opcional)

```bash
cd web
npx vercel link        # una sola vez, elige el proyecto d1sruptivos-web
npx vercel env pull .env.local
npm run dev
```

`.env.local` está ignorado por git; nunca se sube.

## 5. Verificar el primer deploy

1. **Deployments**: el deploy de `main` aparece con estado **Ready** y la etiqueta **Production**.
2. Abre la URL `https://d1sruptivos-web.vercel.app` (o la que muestre Vercel) y revisa:
   - Carga la Home, `/cotizar`, `/equipo` y un caso de `/portafolio/...`.
   - Ver código fuente → busca `og:url`: debe ser `https://www.d1sruptivos.com` (sale de `NEXT_PUBLIC_SITE_URL`; requiere que esté integrada la rama `feat/web-dominio-ssl`, que crea `web/src/lib/site.ts`).
3. Desde una terminal:

   ```bash
   curl -I https://d1sruptivos-web.vercel.app/
   # Esperado: HTTP/2 200 y header "server: Vercel"
   ```

4. **Prueba de preview**: crea una rama cualquiera, haz un commit y push (o abre un PR). En 1-2 minutos aparece un deployment *Preview* con URL propia (`d1sruptivos-web-git-<rama>-<equipo>.vercel.app`). Los previews llevan automáticamente el header `X-Robots-Tag: noindex`, así que Google no los indexa.
5. **Prueba de producción**: al hacer merge de un PR a `main`, se crea un nuevo deployment *Production* sin intervención manual.

Si los pasos 4 y 5 funcionan, el criterio de la tarjeta está cumplido.

## 6. Si algo sale mal

- **Build falla**: Deployments → el deploy → **Build Logs**. Los errores más comunes: Root Directory equivocado (paso 2) o una variable faltante.
- **Volver a la versión anterior**: Deployments → el último deploy bueno → ⋯ → **Instant Rollback** (Promote to Production). No requiere nuevo build.
- **Pausar los deploys automáticos**: Settings → Git → desconectar el repo, o usar "Ignored Build Step". No debería ser necesario.

## 7. ¿Por qué no hay `vercel.json`?

No se agregó porque todo lo que necesita esta tarjeta se resuelve sin él:

- Root Directory, rama de producción, protección de previews y región se configuran en el dashboard (y el Root Directory **no** se puede definir en `vercel.json`).
- La versión de Node se fija en `web/package.json` (`engines`), que Vercel respeta.
- Redirecciones y headers, si se necesitan, se declaran en `web/next.config.ts`, que funciona igual en local (`next start`) y en Vercel, y se puede probar con `curl`.
- La redirección apex → www se configura en Vercel → Domains (ver `docs/dominio-dns.md`).

Se reconsiderará solo si aparece algo que únicamente `vercel.json` permite (p. ej. cron jobs).

## 8. Opcional: no reconstruir cuando solo cambia material fuera de `web/`

La raíz del repo tiene material fuente (brief, logos, `marketing/`) que no se despliega. Si se quiere evitar builds cuando un commit solo toca esos archivos: Settings → Build and Deployment → **Ignored Build Step** → *Custom* →

```bash
git diff HEAD^ HEAD --quiet -- .
```

(Con Root Directory = `web`, el `.` se refiere a `web/`; si no hubo cambios ahí, se omite el build.)
