# Conectar `d1sruptivos.com` a Hostinger (DNS en Namecheap + SSL)

Guía para Armando (dueño de la cuenta de Namecheap y de Hostinger). Objetivo de la tarjeta:

> El dominio y `staging.` cargan con HTTPS desde Hostinger, la versión principal es **www** y el apex redirige con 301, sin tocar el correo.

- **Dominio canónico:** `https://www.d1sruptivos.com` (con www).
- **Apex** `d1sruptivos.com` → **301** a `https://www.d1sruptivos.com` (misma ruta y query). Lo hace el código (`web/src/lib/host-redirects.ts`); las URLs viejas del apex (p. ej. `/contacto`) van directo a su URL nueva en **un solo salto**.
- **Staging:** `https://staging.d1sruptivos.com` (app de la rama `develop`).
- **DNS:** se queda en **Namecheap** (BasicDNS). Solo se cambian los registros **web**. El correo es **Google Workspace**: los MX y TXT **no se tocan**.
- **Cuándo:** la Parte C (cambio de DNS de `@` y `www`) se hace **el día del lanzamiento** (objetivo: 27 oct 2026). Las partes A y B, y el registro de `staging`, se pueden hacer antes sin afectar el sitio actual.
- **Requisito:** las dos apps ya creadas en Hostinger (`docs/deploy-hostinger.md`).

> Plan B (Vercel): la versión anterior de esta guía, con los registros de Vercel, está en el historial de Git de este archivo y en `docs/deploy-vercel.md`.

---

## Estado actual (anotado el 30 sep 2026, para poder revertir)

Registrador: **Namecheap**, DNS **BasicDNS** (nameservers `dns1.registrar-servers.com` y `dns2.registrar-servers.com`). Vence 2027-06-30.

| Tipo | Host | Valor | TTL | ¿Se toca? |
| --- | --- | --- | --- | --- |
| A | `@` | `162.159.140.166` | 30 min (Automatic) | **Sí**, se reemplaza el día del lanzamiento |
| CNAME | `www` | `sites.ludicrous.cloud.` | 30 min (Automatic) | **Sí**, se reemplaza el día del lanzamiento |
| MX | `@` | `aspmx.l.google.com` (1), `alt1.aspmx.l.google.com` (5), `alt2.aspmx.l.google.com` (5), `aspmx2.googlemail.com` (10), `aspmx3.googlemail.com` (10) | 30 min | **NO TOCAR** (correo de Google Workspace) |
| TXT | `@` | `anthropic-domain-verification-a8pc5x=...` | | **NO TOCAR** |
| TXT | `@` | `anthropic-domain-verification-34pm09=...` | | **NO TOCAR** |
| TXT | SPF / DMARC / DKIM | los de `docs/correo-spf-dkim-dmarc.md` | | **NO TOCAR** |
| CAA | | (no hay) | | No hace falta crear |

Hoy el sitio anterior ("Agency template") responde así: `https://d1sruptivos.com` → 200 y `https://www.d1sruptivos.com` → 301 al apex.

> Antes de empezar, **toma una captura de pantalla** de Namecheap → Domain List → `d1sruptivos.com` → **Advanced DNS** completa. Es el respaldo para revertir.

> **AVISO:** en ningún paso se borran ni modifican los registros **MX** ni los **TXT**. Si se borran los MX, **deja de llegar el correo** del equipo. En "Mail Settings" de Namecheap debe seguir seleccionado **Custom MX**. Por eso **no** se cambian los nameservers a Hostinger (su opción "recomendada"): moverían todo el DNS, incluido el correo.

---

## Parte A. Obtener la IP de Hostinger (se puede hacer antes)

1. hPanel → **Websites** → sitio `d1sruptivos.com` → **Dashboard**. Copia la **IP del hosting** (en el resumen del sitio, o en **Check guide** junto al aviso "Domain not connected" → opción *A record*).
2. Haz lo mismo con el sitio `staging.d1sruptivos.com` (normalmente es la misma IP; usa la que muestre ese sitio).
3. Anótalas aquí:

   | Registro | Host en Namecheap | Valor |
   | --- | --- | --- |
   | A | `@` | `[PENDIENTE: IP de Hostinger del sitio d1sruptivos.com]` |
   | A | `www` | `[la misma IP]` |
   | A | `staging` | `[PENDIENTE: IP del sitio staging.d1sruptivos.com]` |

   - Si hPanel muestra también una **IPv6**, agrega además registros **AAAA** con los mismos hosts. Si no la muestra, no crees AAAA.
   - Hostinger documenta `www` como registro **A** (no CNAME). Usa A.

## Parte B. Staging y TTL (1-2 días antes del lanzamiento, p. ej. 25 oct)

**Staging** no afecta al sitio actual, así que se conecta primero (sirve de ensayo):

1. Namecheap → **Domain List** → `d1sruptivos.com` → **Manage** → **Advanced DNS** → **Add New Record** → `A Record` → Host `staging` → Value: IP de staging → TTL **5 min** → palomita verde.
2. Espera a que resuelva (sección "Verificación") y en hPanel → sitio `staging.d1sruptivos.com` → **Security → SSL** → **Install SSL** → espera *Active* → activa **Force HTTPS**.
3. Comprueba: `node scripts/check-deploy.mjs staging https://staging.d1sruptivos.com` (desde `web/`).

**Bajar el TTL** de los registros que se cambiarán el día del lanzamiento:

1. En los registros **A `@`** y **CNAME `www`** actuales (solo esos dos) → lápiz → TTL **5 min** → guardar.
2. Espera al menos 30 min (el TTL anterior) antes de la Parte C. Lo ideal es hacerlo el día anterior.

## Parte C. Cambio de DNS (día del lanzamiento)

Hazlo en un horario de poco tráfico, con hPanel abierto en otra pestaña.

1. Confirma que el último deploy de `main` en Hostinger está **Completed** (hPanel → sitio → **Deployments**) y que en Runtime Logs no hay errores `[env]`.
2. Namecheap → **Advanced DNS** → **Host Records**:
   1. **Borra** `A Record | @ | 162.159.140.166`.
   2. **Borra** `CNAME Record | www | sites.ludicrous.cloud.`.
   3. Revisa que **no** haya otros `A`/`AAAA`/`CNAME`/`URL Redirect` con host `@` o `www` (Namecheap a veces trae "URL Redirect Record" o "parking"). Si hay, bórralos. **No toques MX ni TXT.**
   4. **Add New Record** → `A Record` → Host `@` → IP de Hostinger → TTL **5 min**.
   5. **Add New Record** → `A Record` → Host `www` → la misma IP → TTL **5 min**.
   6. (Solo si hPanel dio IPv6) `AAAA Record` para `@` y `www`.
3. **Save All Changes** si aparece el botón.
4. En hPanel → **Domains** el estado pasa a verde cuando el DNS propaga (minutos con TTL de 5 min).
5. **SSL:** hPanel → sitio `d1sruptivos.com` → **Security → SSL** → **Install SSL** (cubre `d1sruptivos.com` y `www`). Espera *Active* (unos minutos). Si falla, es que el DNS aún no propaga: espera y reintenta.
6. **Force HTTPS:** en el mismo panel, activa **Force HTTPS**. Resultado: `http://` → `https://` (Hostinger) y apex → www (la app). `http://d1sruptivos.com` cuesta 2 saltos (https, luego www); es normal y Google lo sigue sin problema.
   - Entre el cambio de DNS y el SSL activo alguien puede ver un aviso de certificado. Es esperado y dura minutos.

## Verificación

### 1. DNS

Windows (PowerShell o CMD):

```powershell
nslookup -type=A d1sruptivos.com 8.8.8.8
nslookup -type=A www.d1sruptivos.com 8.8.8.8
nslookup -type=A staging.d1sruptivos.com 8.8.8.8
nslookup -type=MX d1sruptivos.com 8.8.8.8
```

macOS / Linux:

```bash
dig +short A d1sruptivos.com @8.8.8.8
dig +short A www.d1sruptivos.com @8.8.8.8
dig +short A staging.d1sruptivos.com @8.8.8.8
dig +short MX d1sruptivos.com @8.8.8.8
```

Esperado: las tres A = IP(s) de Hostinger de la Parte A; MX = los 5 de Google, **iguales que antes**. Propagación global: <https://dnschecker.org>. También MXToolbox (<https://mxtoolbox.com/SuperTool.aspx>, "MX Lookup") para el correo.

### 2. HTTPS y redirecciones

```bash
curl -I https://www.d1sruptivos.com
# HTTP 200, con strict-transport-security y content-security-policy

curl -I https://d1sruptivos.com/contacto?utm_source=prueba
# 301  location: https://www.d1sruptivos.com/cotizar?utm_source=prueba

curl -I http://www.d1sruptivos.com
# 301 a https://www.d1sruptivos.com/

curl -s https://www.d1sruptivos.com/robots.txt
# Allow: /  y  Sitemap: https://www.d1sruptivos.com/sitemap.xml

curl -I https://staging.d1sruptivos.com
# 200 y x-robots-tag: noindex, nofollow
```

O todo junto: `node scripts/check-deploy.mjs production https://www.d1sruptivos.com` (desde `web/`).

En el navegador: candado → **El certificado es válido** para `www.d1sruptivos.com`, `d1sruptivos.com` y `staging.d1sruptivos.com`. SSL Labs: <https://www.ssllabs.com/ssltest/> (esperado: A).

### 3. Sitio y correo

- Ver código fuente de la Home → `og:url` y `canonical` = `https://www.d1sruptivos.com`.
- Envía un correo de prueba desde y hacia una cuenta `@d1sruptivos.com`: debe funcionar igual (confirma que no se tocaron los MX).
- Activa el deploy check automático (`docs/deploy-hostinger.md`, paso 7).

### 4. Subir TTL (24-48 h después, cuando todo esté estable)

En Namecheap, cambia el TTL de los A `@`, `www` y `staging` a **Automatic** (30 min).

---

## Cómo revertir (si algo sale mal)

1. Namecheap → Advanced DNS:
   - Borra los A `@` y `www` de Hostinger.
   - Vuelve a crear: `A Record | @ | 162.159.140.166 | 5 min` y `CNAME Record | www | sites.ludicrous.cloud. | 5 min`.
   - `staging` puede quedarse (no afecta al sitio anterior).
2. Con TTL de 5 min, la mayoría de los visitantes vuelve a ver el sitio anterior en 5-30 min.
3. En Hostinger no hay que borrar nada.
4. Si el problema es del código y no del DNS, **no** reviertas el DNS: usa el rollback de código (`README.md` → Rollback).

> El sitio anterior ("Agency template" en `sites.ludicrous.cloud`) debe **seguir activo** hasta que el nuevo esté estable, para que el plan de reversa funcione. No canceles ese servicio el mismo día.

---

## Opcional: Cloudflare delante (no implementado)

Se puede poner Cloudflare (plan Free) como DNS + proxy para tener WAF, caché en el borde y protección DDoS. **No es necesario para lanzar** y añade otra pieza. Si se decide:

1. Crear la zona en Cloudflare, revisar que importe **todos** los registros (MX y TXT incluidos) y cambiar los nameservers en Namecheap a los de Cloudflare (esto sí mueve todo el DNS: revisar el correo con cuidado).
2. Registros A `@`, `www`, `staging` → IP de Hostinger, **proxied** (nube naranja). MX y TXT: solo DNS (nube gris).
3. SSL/TLS → modo **Full (strict)** (Hostinger ya tiene certificado válido). Nunca "Flexible": crea bucles de redirección con Force HTTPS.
4. La IP real del visitante llega en `CF-Connecting-IP`; el rate limit de `/cotizar` tendría que leer esa cabecera (y solo si la petición viene de rangos de Cloudflare). Ver `docs/deploy-hostinger.md`, sección 10.
5. Turnstile ya es de Cloudflare; no cambia nada.

## Notas

- **`NEXT_PUBLIC_SITE_URL`:** en hPanel, producción = `https://www.d1sruptivos.com` y staging = `https://staging.d1sruptivos.com` (sin `/` final). Son obligatorias: sin ellas el build falla a propósito (`docs/deploy-hostinger.md`, sección 6).
- **Redirecciones 301 de URLs viejas:** tabla en `docs/redirecciones-301.md`; funcionan en apex y www.
- **HSTS `preload`:** no está activado; ver `docs/seguridad-headers.md`.
