# Redirecciones 301 desde el sitio anterior

Criterio de la tarjeta:

> Todas las URLs viejas redirigen con 301, o se confirma que no había sitio anterior y se archiva la tarjeta.

**Sí había sitio anterior** (dos, de hecho). Todas sus URLs conocidas quedan cubiertas con 301 en el sitio nuevo.

- Código: tabla en `web/src/lib/legacy-redirects.ts`, aplicada por `redirects()` en `web/next.config.ts`.
- Tests: `web/e2e/redirects.spec.ts` (status y `Location` de cada URL, variantes de mayúsculas, query string, barra final, y que ninguna ruta del sitio nuevo quede redirigida).

---

## 1. Inventario de sitios anteriores

### 1.1 "Agency template" en `d1sruptivos.com` (se reemplaza el día del lanzamiento)

Sitio hecho con GoHighLevel / LeadConnector (título `Agency template`), servido por `sites.ludicrous.cloud` detrás de Cloudflare. `www.d1sruptivos.com` → 301 al apex.

Cómo se descubrieron las URLs (solo lectura, 2026-10-01):

```bash
curl -s https://d1sruptivos.com/robots.txt     # 200, vacío (no restringe nada)
curl -s https://d1sruptivos.com/sitemap.xml    # 200, <urlset> vacío (sin URLs)
curl -s https://d1sruptivos.com/               # se extrajeron los href internos
# y se siguieron los links internos de cada página encontrada
```

Páginas encontradas (links internos de la navegación y el footer de todas las páginas):

| URL vieja | Estado hoy | Contenido |
| --- | --- | --- |
| `/` | 200 | Home |
| `/home` | 200 | Home (duplicada) |
| `/nosotros` | 200 | Nosotros |
| `/servicios` | 200 | Servicios |
| `/contacto` | 200 | Contacto (formulario) |
| `/termsprivacy` | 200 | Política de privacidad + términos |
| `/casos-de-%C3%A9xito` (`/casos-de-éxito`) | **404** (enlazada en el menú, pero rota) | Casos de éxito |

### 1.2 Wix en `d1sruptivos.wixsite.com/home`

Subdominio de Wix: **no lo podemos redirigir** desde nuestro dominio (ver sección 5). Páginas de su sitemap: `/contacto` ("Contacto | D1SRUPTIVOS Agencia de Marketing Digital"), `/members`, `/team` (403, solo miembros), `/photo-albums` y `/limones` (títulos "… | D1 HUB"). Ninguna responde hoy en `d1sruptivos.com` (todas 404), pero se redirigen por si alguna vez se enlazaron con el dominio propio.

## 2. Tabla de redirecciones

Todas con **301**, sin distinguir mayúsculas y conservando el query string (`/contacto?utm_source=x` → `/cotizar?utm_source=x`).

| URL vieja | Origen | → URL nueva | Por qué |
| --- | --- | --- | --- |
| `/home` | Agency template | `/` | Era la home duplicada. |
| `/nosotros` | Agency template | `/#nosotros` | "Nosotros" es la sección About de la home (`id="nosotros"`). |
| `/servicios` | Agency template | `/#servicios` | Sección Servicios de la home (`id="servicios"`). No hay página propia. |
| `/casos-de-éxito` (`/casos-de-%C3%A9xito`) | Agency template | `/#portafolio` | Sección Portafolio de la home; los casos viven en `/portafolio/<slug>` y no hay índice propio. |
| `/casos-de-exito` | Agency template (variante sin acento) | `/#portafolio` | Por si se enlazó o se escribió sin acento. |
| `/contacto` | Agency template y Wix | `/cotizar` | El formulario de contacto es ahora la cotización. |
| `/termsprivacy` | Agency template | `/aviso-de-privacidad` | La página era sobre todo la política de privacidad; los términos están en `/terminos` (enlazado desde el footer de todas las páginas). |
| `/contact` | Wix (variante en inglés) | `/cotizar` | Mismo motivo que `/contacto`. |
| `/team` | Wix | `/` (mientras `/equipo` esté oculto; `/equipo` cuando `TEAM_PAGE_ENABLED` sea `true`) | Equivalente directo cuando la página de equipo esté activa (`web/src/lib/features.ts`). |
| `/members` | Wix ("D1 HUB") | `/` | Área de miembros sin equivalente público. Ver 2.1. |
| `/photo-albums` | Wix ("D1 HUB") | `/` | Álbumes internos sin equivalente. Ver 2.1. |
| `/limones` | Wix ("D1 HUB") | `/` | Página interna sin equivalente. Ver 2.1. |

Rutas que **no** se redirigen porque existen en el sitio nuevo: `/`, `/cotizar`, `/equipo`, `/portafolio/*`, `/aviso-de-privacidad`, `/terminos`, `/sitemap.xml`, `/robots.txt`, `/api/quote`, `/monitoring` (si se integra Sentry). El test `no redirect source shadows a page of the new site` falla si alguien crea una página con el mismo path que una redirección.

### 2.1 ¿410 en vez de redirigir a la home?

Para `/members`, `/photo-albums` y `/limones` se consideró responder **410 Gone** (no tienen equivalente y Google trata un redirect "a la home" de una página sin relación como *soft 404*). Se descartó porque:

1. Esas URLs **nunca existieron en `d1sruptivos.com`** (hoy dan 404 ahí); vivían en `wixsite.com`. No hay nada indexado bajo nuestro dominio que haya que retirar, así que un 410 no aporta nada de SEO.
2. Un 410 necesita código extra (Route Handlers o `proxy.ts`, que además tocaría el trabajo de seguridad en paralelo); `redirects()` solo emite 30x.
3. Si una persona llega por un enlace viejo, ve la home en vez de una página de error.

Si Armando prefiere 410, basta con quitar esas tres filas de `web/src/lib/legacy-redirects.ts` (responderán el 404 de marca, prácticamente equivalente).

### 2.2 301 vs 308 (`statusCode` vs `permanent`)

- En Next.js 16, `permanent: true` emite **308** y `permanent: false` **307**. La opción `statusCode` permite fijar otro código (no se pueden usar ambas).
- Se usa `statusCode: 301` porque la tarjeta pide 301 y es el código permanente más reconocido por herramientas de SEO y clientes antiguos.
- Diferencia: 308 obliga a repetir el mismo método HTTP (un `POST` sigue siendo `POST`); con 301 algunos clientes cambian `POST` a `GET`. Para estas páginas (solo `GET`) no hay diferencia práctica, y para Google ambos son redirecciones permanentes que transfieren la señal.

### 2.3 Barra final, apex y número de saltos

- **Barra final:** Next.js primero quita la barra con un 308 (`/contacto/` → `/contacto`) y luego aplica el 301 (`/contacto` → `/cotizar`): 2 saltos, ambos permanentes. Es el comportamiento estándar del sitio (`trailingSlash: false`); los links del sitio viejo no usaban barra final.
- **Apex → www:** el sitio viejo vivía en `https://d1sruptivos.com`. La app redirige el apex por host (`web/src/lib/host-redirects.ts`, 301) y las URLs de la tabla van **en un solo salto** a su destino nuevo en www: `https://d1sruptivos.com/contacto` → `https://www.d1sruptivos.com/cotizar`. Cualquier otra ruta del apex va a la misma ruta en www. Con `http://` hay un salto previo a `https://` (Force HTTPS de Hostinger, `docs/dominio-dns.md`). Pruebas: `e2e/redirects.spec.ts` ("apex -> www").
- **Mayúsculas:** `/Contacto`, `/TEAM` también redirigen. Única excepción conocida: `/casos-de-%C3%89xito` (É mayúscula codificada) no coincide; nunca se enlazó así.
- **Header `Location`:** Next lo emite relativo (`location: /cotizar`), válido según RFC 9110.

## 3. Cómo verificarlo

En local (contra `next start`):

```bash
cd web
npm run build && npx next start -p 3000
# en otra terminal:
curl -sI http://localhost:3000/contacto | grep -iE "^HTTP|^location"
#   HTTP/1.1 301 Moved Permanently
#   location: /cotizar
for p in /home /nosotros /servicios /casos-de-%C3%A9xito /casos-de-exito /contacto /termsprivacy /contact /team /members /photo-albums /limones; do
  curl -s -o /dev/null -w "%{http_code} $p -> %{redirect_url}\n" "http://localhost:3000$p"
done
```

Tests automáticos: `E2E_PORT=3430 npm run test:e2e` (incluye `e2e/redirects.spec.ts`).

Después del lanzamiento (producción):

```bash
curl -sI https://d1sruptivos.com/contacto        # 301/308 → https://www.d1sruptivos.com/contacto
curl -sIL https://d1sruptivos.com/contacto | grep -iE "^HTTP|^location"   # cadena completa, termina en 200 /cotizar
curl -sI https://www.d1sruptivos.com/termsprivacy # 301 → /aviso-de-privacidad
```

## 4. Después del lanzamiento (Pendiente humano)

- [ ] Correr la verificación de producción de la sección 3 y pegar la salida en la tarjeta.
- [ ] Google Search Console (propiedad de dominio `d1sruptivos.com`): enviar `https://www.d1sruptivos.com/sitemap.xml` y revisar en 2-4 semanas *Páginas → Página con redirección* (deben aparecer las URLs viejas). No hace falta "Cambio de dirección": el dominio es el mismo.
- [ ] Si en Search Console o en Analytics aparecen otras URLs viejas con tráfico (p. ej. páginas de embudos de GoHighLevel que no estaban enlazadas), agregarlas a `web/src/lib/legacy-redirects.ts` y a esta tabla.

## 5. Sitio de Wix (no redirigible por nosotros)

`d1sruptivos.wixsite.com/home` es un subdominio de Wix: solo Wix controla sus respuestas. Opciones para Armando (**Pendiente humano**, decisión de negocio):

1. **Despublicar** el sitio de Wix (Wix → Configuración → Despublicar), o
2. Si se quiere conservar el "D1 HUB" interno, marcarlo como **no indexable** (Wix → SEO → "Permitir que los motores de búsqueda indexen tu sitio" = No) y poner un enlace visible a `https://www.d1sruptivos.com`.

Así Google deja de mostrar contenido duplicado/antiguo de la agencia en `wixsite.com`.

## 6. Cómo revertir

- Una redirección: borrar su fila en `web/src/lib/legacy-redirects.ts` (y en `EXPECTED` de `web/e2e/redirects.spec.ts`) y desplegar.
- Todas: quitar `redirects()` de `web/next.config.ts`.
- Ojo: los navegadores **cachean los 301** sin fecha de expiración. Revertir no "des-redirige" a quien ya lo visitó; por eso la tabla solo incluye destinos definitivos. Para pruebas temporales usa `permanent: false` (307).
