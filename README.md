# D1SRUPTIVOS — sitio web

Sitio de marca, portafolio y captación de leads de D1SRUPTIVOS. La app (Next.js 16) vive en [`web/`](web/); las guías de operación, en [`docs/`](docs/).

| Entorno | Rama | URL | Dónde |
| --- | --- | --- | --- |
| Producción | `main` | <https://www.d1sruptivos.com> | Hostinger (Node.js Web App) |
| Staging | `develop` | <https://staging.d1sruptivos.com> (no indexable) | Hostinger (Node.js Web App) |
| Local | cualquiera | <http://localhost:3000> | `cd web && npm run dev` |

## Desarrollo

```bash
cd web
npm ci
npm run dev          # http://localhost:3000
npm run lint
npm run build        # build de producción (standalone)
npm run start:standalone   # sirve el build como en Hostinger (PORT=3000 por defecto)
E2E_PORT=3600 npm run test:e2e   # Playwright con el Chrome del sistema
```

Variables de entorno: copia `web/.env.example` a `web/.env.local` (nunca se sube al repo).

## Deploy

- Un **push a `main`** publica en producción y un **push a `develop`** publica en staging: Hostinger compila y publica solo desde GitHub. Guía completa: [`docs/deploy-hostinger.md`](docs/deploy-hostinger.md). DNS y SSL: [`docs/dominio-dns.md`](docs/dominio-dns.md).
- Cada PR y cada push a `develop`/`main` corre CI (lint, build, E2E): [`.github/workflows/ci.yml`](.github/workflows/ci.yml).
- Después de cada deploy, [`deploy-check.yml`](.github/workflows/deploy-check.yml) revisa el sitio en vivo (robots, noindex de staging, redirecciones).
- Flujo: `feat/web-*` → PR a `develop` (staging) → PR `develop` → `main` (producción). Sin push directo ni force push a `main`.
- Plan B: Vercel ([`docs/deploy-vercel.md`](docs/deploy-vercel.md)).

## Rollback

Hostinger solo conserva el build que está en línea (no tiene "volver al deploy anterior"), así que el rollback se hace **por Git**. Un build que falla nunca reemplaza al que está en línea: si el problema es un build roto, el sitio ya sigue con la versión anterior y no hay nada que revertir.

### Opción 1 (recomendada): revertir el cambio con `git revert`

No reescribe historia, queda registrado y pasa por CI.

1. Identifica el merge o commit que rompió producción: GitHub → **Commits** de `main`, o hPanel → sitio → **Deployments** (muestra el commit de cada deploy).
2. Si fue un PR: en GitHub abre el PR mergeado → botón **Revert** → se crea un PR de reversa → mergearlo a `main`.
   Por línea de comandos:

   ```bash
   git fetch origin
   git switch -c fix/revert-<sha-corto> origin/main
   git revert <sha>            # para un merge commit: git revert -m 1 <sha>
   git push -u origin fix/revert-<sha-corto>
   # abrir PR a main, esperar CI en verde y mergear
   ```

3. Hostinger detecta el push a `main` y publica (unos minutos). Sigue el build en hPanel → **Deployments**.
4. Verifica: `cd web && node scripts/check-deploy.mjs production https://www.d1sruptivos.com`.
5. Lleva la reversa también a `develop` (merge de `main` a `develop`) para que staging no reintroduzca el fallo.

### Opción 2 (emergencia, sin esperar CI): publicar un commit anterior con una rama de rollback

Para volver en minutos a una versión que se sabe buena, sin tocar `main`:

1. Crea una rama desde el último commit bueno (el que aparecía como *Current* antes del problema en **Deployments**):

   ```bash
   git fetch origin
   git branch rollback/2026-10-27 <sha-bueno>
   git push origin rollback/2026-10-27
   ```

2. hPanel → sitio de producción → **Deployments → Deployment settings** → **Branch** = `rollback/2026-10-27` → **Save and redeploy**.
3. Verifica (paso 4 de la opción 1).
4. Corrige `main` con la opción 1, vuelve a poner **Branch** = `main` en hPanel (**Save and redeploy**) y borra la rama `rollback/*`.

> Mientras la app apunte a la rama de rollback, los pushes a `main` **no** se publican. No olvides el paso 4.

### Opción 3 (último recurso): respaldo de Hostinger

El plan Business hace respaldos diarios (hPanel → sitio → **Backups**). Cubren `public_html` y bases de datos; el build de Node.js vive en `hbuilds/` y se regenera en cada deploy, así que **restaurar archivos no es una forma fiable de volver a una versión del código** (usa las opciones 1 o 2). Sirve para recuperar archivos del hosting borrados por error; después de restaurar, haz **Running → Restart**.
Las **variables de entorno no están en los respaldos**: guarda una copia de las de cada entorno en el gestor de contraseñas del equipo.

### Simulacro (criterio de la tarjeta: "probado una vez")

Hazlo en **staging** antes del lanzamiento y anota fecha y resultado en Trello:

1. Mergea a `develop` un cambio visible e inofensivo (p. ej. un texto de prueba).
2. Confirma que aparece en `https://staging.d1sruptivos.com`.
3. Revierte con la opción 1 (PR de revert a `develop`) y cronometra hasta que desaparece.
4. Prueba también la opción 2 en staging (rama `rollback/simulacro` → redeploy → volver a `develop`).

### Revertir el DNS

Si el problema es del dominio y no del código: [`docs/dominio-dns.md`](docs/dominio-dns.md) → "Cómo revertir".
