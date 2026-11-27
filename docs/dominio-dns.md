# Conectar `d1sruptivos.com` a Vercel (DNS en Namecheap + SSL)

Guía para Armando (dueño de la cuenta de Namecheap). Objetivo de la tarjeta:

> El dominio carga con HTTPS, la otra variante redirige y no queda ningún dominio de ejemplo en el código (resuelto en `web/src/lib/site.ts`).

- **Dominio canónico:** `https://www.d1sruptivos.com` (con www).
- **Apex** `d1sruptivos.com` → redirige permanente (308/301) a `https://www.d1sruptivos.com`.
- **Cuándo:** el cambio de DNS (Parte C) se hace **el día del lanzamiento** (objetivo: 27 oct 2026), no antes. Las partes A y B se pueden hacer antes sin afectar el sitio actual.
- **Requisito:** el proyecto ya debe estar desplegado en Vercel (`docs/deploy-vercel.md`).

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
| CAA | | (no hay) | | No hace falta crear (sin CAA, Let's Encrypt puede emitir) |

Hoy el sitio anterior ("Agency template") responde así: `https://d1sruptivos.com` → 200 y `https://www.d1sruptivos.com` → 301 al apex.

> Antes de empezar, **toma una captura de pantalla** de Namecheap → Domain List → `d1sruptivos.com` → **Advanced DNS** completa. Es el respaldo para revertir.

> **AVISO:** en ningún paso de esta guía se borran ni modifican los registros **MX** ni los **TXT** existentes (verificación de Anthropic, y más adelante SPF/DMARC de `docs/correo-spf-dkim-dmarc.md`). Si se borran los MX, **deja de llegar el correo** del equipo. En "Mail Settings" de Namecheap debe seguir seleccionado **Custom MX**.

---

## Parte A. Agregar los dominios en Vercel (se puede hacer antes del lanzamiento)

1. Vercel → proyecto `d1sruptivos-web` → **Settings → Domains → Add Domain**.
2. Escribe `www.d1sruptivos.com` → **Add**. Asígnalo al entorno **Production**.
3. Agrega también `d1sruptivos.com` (Vercel suele sugerirlo solo al agregar el otro).
4. Configura la redirección:
   - En la tarjeta de `d1sruptivos.com` → **Edit** → **Redirect to** → `www.d1sruptivos.com` → código **308 Permanent Redirect** (o 301; ambos son permanentes y válidos para SEO) → **Save**.
   - La tarjeta de `www.d1sruptivos.com` debe quedar **sin** redirección (es la principal).
5. Ambas tarjetas mostrarán **"Invalid Configuration"** y los registros DNS que esperan. **Es normal** hasta que se haga la Parte C. El sitio actual sigue funcionando porque el DNS no ha cambiado.
6. **Copia los valores exactos que muestra cada tarjeta** y anótalos aquí:

   | Tarjeta | Tipo | Host en Namecheap | Valor que muestra Vercel |
   | --- | --- | --- | --- |
   | `d1sruptivos.com` | A | `@` | `[PENDIENTE: IP que muestra Vercel]` |
   | `www.d1sruptivos.com` | CNAME | `www` | `[PENDIENTE: destino CNAME que muestra Vercel]` |

   Valores **típicos** de Vercel, solo como referencia: A `76.76.21.21` (o uno específico como `216.198.79.1`) y CNAME `cname.vercel-dns.com` (o uno específico del proyecto con formato `xxxxxxxx.vercel-dns-0XX.com`). **Usa siempre los que muestre Vercel para este proyecto**: la verificación busca exactamente esos.

7. Si Vercel pide además un registro **TXT `_vercel`** (pasa cuando el dominio estuvo ligado a otra cuenta de Vercel), créalo tal cual en Namecheap (Host `_vercel`, valor el que indique Vercel). No afecta al sitio actual y se puede hacer ya.

## Parte B. Bajar el TTL (1-2 días antes del lanzamiento, p. ej. 25 oct)

Para que el cambio se propague rápido y, si hay que revertir, también:

1. Namecheap → **Domain List** → `d1sruptivos.com` → **Manage** → pestaña **Advanced DNS**.
2. En los registros **A `@`** y **CNAME `www`** (solo esos dos) → icono de lápiz → TTL **5 min** → palomita verde para guardar.
3. Espera al menos 30 min (el TTL anterior) antes de la Parte C. Lo ideal es hacerlo el día anterior.

## Parte C. Cambio de DNS (día del lanzamiento)

Hazlo en un horario de poco tráfico, con Vercel abierto en otra pestaña.

1. Confirma que el último deploy de `main` en Vercel está **Ready** y se ve bien en `https://d1sruptivos-web.vercel.app`.
2. Namecheap → **Advanced DNS** → sección **Host Records**:
   1. **Borra** (icono de bote de basura) el registro `A Record | @ | 162.159.140.166`.
   2. **Borra** el registro `CNAME Record | www | sites.ludicrous.cloud.`.
   3. Revisa que **no** haya otros registros `A`/`AAAA`/`CNAME`/`URL Redirect` con host `@` o `www` (Namecheap a veces trae un "URL Redirect Record" o "parking"). Si hay, bórralos también. **No toques MX ni TXT.**
   4. **Add New Record** → `A Record` → Host `@` → Value: la IP de la tabla de la Parte A → TTL **5 min** → guardar.
   5. **Add New Record** → `CNAME Record` → Host `www` → Value: el destino CNAME de la Parte A → TTL **5 min** → guardar.
      - En Namecheap el valor del CNAME puede escribirse con o sin punto final; Namecheap lo normaliza.
3. Pulsa **Save All Changes** si aparece el botón.
4. En Vercel → Settings → Domains, en unos minutos ambas tarjetas pasan a **"Valid Configuration"** (puedes pulsar **Refresh**). Justo después Vercel emite los certificados SSL (Let's Encrypt) para las dos variantes; tarda de segundos a unos minutos.
   - Durante esos minutos alguien puede ver un aviso de certificado. Es esperado y se resuelve solo.

## Parte D. Verificación

### 1. DNS

Windows (PowerShell o CMD):

```powershell
nslookup -type=A d1sruptivos.com 8.8.8.8
nslookup -type=CNAME www.d1sruptivos.com 8.8.8.8
nslookup -type=MX d1sruptivos.com 8.8.8.8
```

macOS / Linux:

```bash
dig +short A d1sruptivos.com @8.8.8.8
dig +short CNAME www.d1sruptivos.com @8.8.8.8
dig +short MX d1sruptivos.com @8.8.8.8
```

Esperado:

- A de `d1sruptivos.com` = la IP de Vercel de la Parte A (ya no `162.159.140.166`).
- CNAME de `www` = el destino de Vercel (ya no `sites.ludicrous.cloud`).
- MX = los 5 de Google, **iguales que antes**.

Propagación global: <https://dnschecker.org> (consulta `A d1sruptivos.com` y `CNAME www.d1sruptivos.com`).

### 2. HTTPS y redirección

```bash
curl -I https://www.d1sruptivos.com
# Esperado: HTTP/2 200  y  server: Vercel

curl -I https://d1sruptivos.com
# Esperado: HTTP/2 308 (o 301)  y  location: https://www.d1sruptivos.com/

curl -I http://d1sruptivos.com
curl -I http://www.d1sruptivos.com
# Esperado: redirección a https (308) y luego a www
```

En el navegador: abre `https://www.d1sruptivos.com` y `https://d1sruptivos.com`, clic en el candado → **El certificado es válido**, emitido para el dominio correspondiente. También puedes usar <https://www.ssllabs.com/ssltest/> con `www.d1sruptivos.com` (esperado: nota A).

### 3. Sitio y metadatos

- Ver código fuente de la Home → `og:url` = `https://www.d1sruptivos.com`.
- Envía un correo de prueba desde y hacia una cuenta `@d1sruptivos.com`: debe seguir funcionando igual (confirma que no se tocaron los MX).

### 4. Subir TTL (24-48 h después, cuando todo esté estable)

En Namecheap, cambia el TTL de los nuevos A `@` y CNAME `www` a **Automatic** (30 min).

---

## Cómo revertir (si algo sale mal)

1. Namecheap → Advanced DNS:
   - Borra el A `@` de Vercel y el CNAME `www` de Vercel.
   - Vuelve a crear: `A Record | @ | 162.159.140.166 | 5 min` y `CNAME Record | www | sites.ludicrous.cloud. | 5 min`.
2. Con TTL de 5 min, la mayoría de los visitantes vuelve a ver el sitio anterior en 5-30 min.
3. En Vercel no hay que borrar nada; los dominios quedarán en "Invalid Configuration" hasta el siguiente intento.
4. Si el problema es del código y no del DNS, no hace falta revertir el DNS: usa **Instant Rollback** en Vercel (`docs/deploy-vercel.md`, sección 6).

> El sitio anterior ("Agency template" en `sites.ludicrous.cloud`) debe **seguir activo** hasta que el nuevo esté estable, para que el plan de reversa funcione. No canceles ese servicio el mismo día.

## Notas

- **Redirecciones 301 de URLs viejas:** el sitio anterior existe. Si tenía páginas con tráfico o indexadas en Google (p. ej. `/services`, `/contact`), hay que mapearlas a las nuevas en `web/next.config.ts`. Es otra tarjeta; **Pendiente humano:** confirmar la lista de URLs del sitio anterior (Google Search Console → Páginas, o un export del sitio actual).
- **`NEXT_PUBLIC_SITE_URL`:** en Vercel → Production debe valer `https://www.d1sruptivos.com` (sin `/` final). Si falta, el código usa ese mismo valor como respaldo en producción y deja un aviso en los logs de build.
- **No migrar los nameservers a Vercel.** Mantener BasicDNS de Namecheap evita mover también los registros de correo. Solo se cambian los dos registros web.
