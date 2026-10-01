# D1SRUPTIVOS — Sitio web

Agencia digital (México). Sitio de marca + portafolio + captación de leads.

## Estructura de la carpeta

- `web/` → **la app** (Next.js). Todos los comandos (`npm run build`, `npm run lint`, tests) se corren dentro de `web/`.
  - `web/CLAUDE.md` / `web/AGENTS.md`: reglas de Next.js 16 (APIs distintas a las de tu entrenamiento → leer `web/node_modules/next/dist/docs/` antes de usar una API).
- Raíz: material fuente (brief `Brief_Web_D1SRUPTIVOS.md`, logos, fuentes Luam, `Clientes/` con assets crudos, PDF de portafolio). No es código; no se despliega.
- `.claude/agents/`: equipo de subagentes (ver abajo).

## Stack

- Next.js **16.3.4** (App Router, Turbopack, React Server Components), React 19.2, TypeScript `strict`.
- Tailwind CSS v4 (`@tailwindcss/postcss`, tokens en `src/app/globals.css`).
- Fuentes: Luam local (`next/font/local`) + Inter (`next/font/google`).
- ESLint 9 flat config (`eslint-config-next` core-web-vitals + typescript).
- Deploy: Vercel (Root Directory `web`). Tests E2E: Playwright con Chrome del sistema (`npm run test:e2e`).
- Contenido: todo en `web/src/lib/data.ts` (servicios, `caseStudies`, `team`, `serviceOptions`).

## Qué ya existe

- **Home** (`src/app/page.tsx`): Hero, About, Servicios, `ClientMarquee` (logos → azul de marca en hover, link a cada caso), Portafolio, Testimonios (Romero, Sunflower, MiLoveUp: **borradores sin validar**), CtaFinal, Nav (con link a Equipo), Footer.
- **`/cotizar`**: `QuoteForm.tsx` cliente con validación local; el envío es **simulado** (sin backend).
- **`/equipo`**: 5 integrantes con placeholders.
- **`/portafolio/[slug]`**: 7 casos (Sunflower Garden, Romero Flower Shop, MTS Luxury Travels, MiLoveUp, CliniqUp, COMEXI, Capital Ferretera) con color de marca, logo y galería. Ya usa `generateStaticParams`, `generateMetadata` básico y `notFound()`.
- **Sunflower Garden** es el caso completo de referencia: ubicación, cliente desde 2021, link real, 3 `StatBadge`, `CaseStudyTimeline` de 6 etapas, 8 chips de servicios, testimonio y CTA propio.
- `src/app/opengraph-image.tsx` global (estático).
- URL del sitio: constante única `SITE_URL` en `src/lib/site.ts` (canónico `https://www.d1sruptivos.com`).

## Checklist de lanzamiento

Vive en Trello: tablero "🎛️ CENTRO DE MANDO | D1SRUPTIVOS", lista "WEB - D1SRUPTIVOS". Las tarjetas se mueven a "👀 En revisión"; **nunca a Hecho** (eso lo hace Armando). Si Trello no es accesible, usar la asignación de tarjetas de `.claude/agents/tech-lead.md`.

## Equipo de agentes (`.claude/agents/`)

`tech-lead` (orquesta, revisa, único que propone commits/PRs) · `infra-devops` · `backend-forms` · `seo-specialist` · `frontend-engineer` · `performance-engineer` · `accessibility-specialist` · `security-engineer` · `analytics-tracking` · `qa-engineer` · `client-content-writer` (contenido de casos en `data.ts`).

## Reglas globales

- **Idioma:** comunicación y reportes en español; código, nombres de variables y commits en inglés (Conventional Commits).
- **No romper:** después de cada tarjeta, `npm run build` y `npm run lint` (en `web/`) deben quedar limpios. Si se agregan tests, también deben pasar.
- **Git:** una rama por tarjeta (`feat/web-<slug-tarjeta>`). Nunca push a `main` ni force push. Commits pequeños. El PR lo abre solo `tech-lead` y solo con aprobación de Armando.
- **Secretos:** jamás en el código ni en commits. Todo por variables de entorno documentadas en `web/.env.example`. Nada secreto con prefijo `NEXT_PUBLIC_`. Si falta una llave o cuenta: fallback seguro (p. ej. en dev se registra en consola en lugar de enviar) y marcarlo como **Pendiente humano**.
- **Contenido real:** no inventar cifras, testimonios, nombres ni datos de clientes. Lo que sea borrador se marca con `// TODO(contenido): validar con cliente` y se lista en el reporte.
- **Legal:** no redactar texto legal definitivo (aviso de privacidad, términos). Solo estructura con marcadores para el abogado.
- **Alcance:** no tocar lo que no pide la tarjeta. Otros problemas → "Riesgos / notas".
- **Calidad:** TypeScript estricto sin `any`; Server Components por defecto, `"use client"` solo cuando haga falta; ninguna dependencia nueva sin justificarla en el reporte.
- **Verificación:** no declarar "terminado" sin evidencia (comando corrido, salida, captura o test).

## Formato de reporte de entrega

```
## Reporte · <tarjeta>
Estado: ✅ Terminado | 🟡 Parcial | ⛔ Bloqueado
Qué hice:
Archivos tocados:
Cómo verificarlo:
Pendiente humano (cuentas, llaves, DNS, aprobaciones):
Riesgos / notas:
```
