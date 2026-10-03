# Autenticación de correo de `d1sruptivos.com`: SPF, DKIM y DMARC

Guía para Armando (cuenta de Namecheap, super administrador de Google Workspace y administrador de GoHighLevel). Objetivo de la tarjeta:

> mail-tester ≥ 9/10 y los correos del formulario llegan a bandeja principal en Gmail y Outlook.

## Lo importante en 5 líneas

- **Se puede hacer YA**, en Namecheap, sin esperar al lanzamiento: estos registros son de correo y **no afectan al sitio web** (ni al actual ni al nuevo).
- **Mejora también el correo actual del equipo** (Google Workspace): hoy el dominio **no tiene SPF, DKIM ni DMARC** (verificado el 30 sep 2026), así que Gmail, Outlook y Yahoo pueden marcar como spam lo que manda el equipo. Desde 2024, Google y Yahoo exigen SPF/DKIM y DMARC a quien envía mucho correo.
- **No se tocan los MX** de Google (host `@`) ni los dos TXT `anthropic-domain-verification-...`.
- La confirmación al prospecto de `/cotizar` la manda **GoHighLevel** (LC Email) desde un **subdominio dedicado** (`envios.d1sruptivos.com`), con registros propios que no tocan los del dominio raíz. El sitio solo manda un **correo de respaldo** al equipo por SMTP (Google Workspace hoy).
- Orden: **SPF → DKIM de Google → subdominio de GoHighLevel → esperar 48 h → DMARC `p=none` → 2-4 semanas → `p=quarantine`**.

> **Para la tarjeta de Trello:** la sección 7 ("Pasos en Namecheap") está escrita para copiarse tal cual, sin depender de este repo.

---

## 0. Estado actual (30 sep 2026)

| Tipo | Host | Valor | ¿Se toca? |
| --- | --- | --- | --- |
| MX | `@` | `aspmx.l.google.com` (1), `alt1.aspmx.l.google.com` (5), `alt2.aspmx.l.google.com` (5), `aspmx2.googlemail.com` (10), `aspmx3.googlemail.com` (10) | **NO** |
| TXT | `@` | `anthropic-domain-verification-a8pc5x=...` | **NO** |
| TXT | `@` | `anthropic-domain-verification-34pm09=...` | **NO** |
| TXT SPF | `@` | (no existe) | Se crea (paso 1) |
| TXT DKIM | `google._domainkey` | (no existe) | Se crea (paso 2) |
| Registros de GoHighLevel | `envios` y derivados | (no existen) | Se crean (paso 3.1) |
| TXT DMARC | `_dmarc` | (no existe) | Se crea (paso 4) |

Remitentes que usarán el dominio:

| Remitente | Para qué | Cómo se autentica |
| --- | --- | --- |
| Google Workspace | Correo del equipo **y** correo de respaldo del formulario (SMTP `smtp.gmail.com`, opción recomendada) | SPF en el apex + DKIM `google._domainkey` |
| GoHighLevel / LeadConnector (LC Email) | Confirmación al prospecto (workflow "Lead web" / "Confirmación cotización") y cualquier otro correo que mande el CRM | Subdominio dedicado `envios.d1sruptivos.com`: SPF, DKIM, MX y CNAME propios (los da GHL) |
| Buzón de Hostinger (solo si se elige en lugar de Google para el respaldo) | Correo de respaldo del formulario (SMTP `smtp.hostinger.com`) | `include:_spf.mail.hostinger.com` en el SPF del apex + 3 CNAME DKIM `hostingermail-*` (paso 3.2). **No recomendado** mientras el correo del dominio viva en Google |

El sitio web **no** envía correo al prospecto: solo el respaldo al equipo cuando GoHighLevel falla. El que más volumen manda hacia afuera es GoHighLevel, por eso va aislado en su propio subdominio (si su reputación se daña, el correo del equipo no se afecta).

### Dónde se edita en Namecheap

Namecheap → **Domain List** → `d1sruptivos.com` → **Manage** → pestaña **Advanced DNS**:

- **Host Records**: aquí van los TXT (SPF, DKIM, DMARC) y CNAME.
- **Mail Settings**: aquí están los MX (debe seguir en **Custom MX** con los 5 de Google). Solo se **agregan** aquí los 2 MX del subdominio de GoHighLevel (paso 3.1), **sin modificar ni borrar las filas de Google**.

Reglas al capturar en Namecheap:

- En **Host** se escribe solo la parte izquierda: `@`, `_dmarc`, `google._domainkey`, `envios`. **Nunca** `envios.d1sruptivos.com` (Namecheap le agregaría el dominio otra vez). Si GoHighLevel muestra `email.envios.d1sruptivos.com`, en Host va `email.envios`.
- En **Value** de los TXT se pega el texto **sin comillas**.
- TTL: **Automatic** (30 min) salvo que se indique otro.

> Antes de empezar, toma una **captura de pantalla** de Advanced DNS completa (Host Records y Mail Settings). Es tu respaldo para revertir.

---

## 1. SPF (un solo registro para el apex)

Crear en **Host Records → Add New Record**:

| Tipo | Host | Value | TTL |
| --- | --- | --- | --- |
| TXT Record | `@` | `v=spf1 include:_spf.google.com ~all` | Automatic |

Notas:

- **Solo puede existir UN registro SPF** (un solo TXT que empiece con `v=spf1`) en `@`. Si en el futuro otro servicio pide "agregar SPF", **no se crea un segundo**: se agrega su `include:` dentro de este mismo, antes de `~all`. Ejemplo: `v=spf1 include:_spf.google.com include:otro-servicio.com ~all`.
- `~all` (soft fail) es lo que recomienda Google. No usar `-all` por ahora.
- Límite: máximo **10 consultas DNS** (cada `include:` cuenta, y los que traen anidados también). Hoy usamos 1.
- **GoHighLevel NO va en este SPF**: su SPF vive en el subdominio `envios` (paso 3.1). No agregues `include:mailgun.org` al apex.
- El correo de respaldo por **Google Workspace** ya queda cubierto por este registro. Solo si se usara un buzón de **Hostinger** se agrega su `include:` aquí (paso 3.2).
- Los dos TXT de Anthropic **siguen igual**; conviven sin problema con el SPF.

Fuente: Google Workspace Admin Help, "Set up SPF" (valor `v=spf1 include:_spf.google.com ~all`).

## 2. DKIM de Google Workspace

1. Entra a <https://admin.google.com> como super administrador.
2. Menú → **Apps → Google Workspace → Gmail → Autenticar correo electrónico** (*Authenticate email*).
3. Elige el dominio `d1sruptivos.com` → **Generar registro nuevo** (*Generate new record*).
4. Longitud de clave: **2048** bits. Prefijo del selector: **`google`** (el predeterminado).
5. Google muestra dos datos. Créalos en Namecheap → **Host Records → Add New Record**:

   | Tipo | Host | Value | TTL |
   | --- | --- | --- | --- |
   | TXT Record | `google._domainkey` | El texto que muestra Google, empieza con `v=DKIM1; k=rsa; p=...` (cópialo completo) | Automatic |

   - Si Namecheap no acepta el valor largo de 2048 bits, vuelve al paso 3 y genera la clave de **1024** bits (Google lo indica como alternativa).
6. Espera a que el registro sea visible (ver "Verificación" abajo; normalmente minutos, hasta 48 h) y en el Admin console pulsa **Iniciar autenticación** (*Start authentication*). El estado debe cambiar a "Autenticando correo electrónico con DKIM".

Nota de Google: si Gmail se activó hace menos de 24-72 h, la clave aún no se puede generar. No es el caso de D1SRUPTIVOS (el correo ya funciona), pero si aparece ese aviso, solo hay que esperar.

Fuente: Google Workspace Admin Help, "Set up DKIM".

## 3. Remitentes adicionales

### 3.1 GoHighLevel / LeadConnector: subdominio de envío dedicado (confirmación al prospecto)

**Pendiente humano** (administrador de la sub-cuenta de GoHighLevel + Namecheap). Hazlo **antes** de publicar el workflow de confirmación y **antes** de subir DMARC a `quarantine`.

Subdominio elegido: **`envios.d1sruptivos.com`** (el mismo que pide el control 5 de `docs/cotizar-backend.md` §6.1). Debe ser un subdominio **nuevo, que no se use para nada más**. **Nunca** des de alta el dominio raíz `d1sruptivos.com` en GoHighLevel: rompería el correo de Google Workspace.

1. GoHighLevel (sub-cuenta de D1SRUPTIVOS) → **Settings → Email Services → Dedicated Domain & IP** → **+ Add Domain** → escribe `envios.d1sruptivos.com` → **Add & Verify**.
2. Si GoHighLevel ofrece configurar el DNS automáticamente, elige la opción **manual** (así ves cada registro y sabes qué se agregó).
3. GoHighLevel muestra **5 registros**. **Copia los valores exactos de GoHighLevel**; los de la tabla son la forma típica (su proveedor de envío es Mailgun) y sirven para saber dónde va cada uno:

   | Dónde en Namecheap | Tipo | Host | Value (forma típica; usar el de GHL) | Prioridad | TTL |
   | --- | --- | --- | --- | --- | --- |
   | Host Records → Add New Record | TXT Record | `envios` | `v=spf1 include:mailgun.org ~all` | | Automatic |
   | Host Records → Add New Record | TXT Record | `<selector>._domainkey.envios` (el selector lo da GHL) | `k=rsa; p=MIGfMA0...` (clave completa que da GHL) | | Automatic |
   | **Mail Settings** (Custom MX) → Add New Record | MX Record | `envios` | `mxa.mailgun.org` | `10` (o la que diga GHL) | Automatic |
   | **Mail Settings** (Custom MX) → Add New Record | MX Record | `envios` | `mxb.mailgun.org` | `10` (o la que diga GHL) | Automatic |
   | Host Records → Add New Record | CNAME Record | `email.envios` | `mailgun.org` | | Automatic |

   - Solo se **agregan** registros. **No** edites ni borres nada existente.
   - Los 2 MX van en `envios` como **filas nuevas** en Mail Settings. **Las 5 filas de Google (host `@`) no se modifican.** En Namecheap la columna de prioridad no tiene título: es la columna vacía después de Value. Estos MX solo reciben rebotes y respuestas del subdominio; **no cambian a dónde llega el correo del equipo**.
   - El SPF de `envios` es **independiente** del SPF del apex (son hosts distintos): no hay que juntar nada.
   - El CNAME `email.envios` es el de seguimiento de clics/aperturas de GHL.
   - Si GoHighLevel muestra también un DMARC para `_dmarc.envios`, **no lo agregues**: el DMARC del dominio raíz (paso 4) ya cubre al subdominio y debe existir uno solo.
4. Espera 15-30 min y en GoHighLevel → menú de tres puntos junto al dominio → **Verify domain**. Todos los registros deben quedar en verde. Puede tardar hasta 24-48 h; si sigue en rojo, revisa que en Host no se haya escrito el dominio completo.
5. En el workflow de confirmación (acción **Send Email**): **From** = un buzón del subdominio, p. ej. `[PENDIENTE: remitente de la confirmación, p. ej. hola@envios.d1sruptivos.com]`; **Reply-To** = buzón del equipo `@d1sruptivos.com` (para que las respuestas del prospecto lleguen a Google Workspace).
6. Con esto GoHighLevel firma DKIM con `envios.d1sruptivos.com` y usa ese subdominio como dominio de retorno: ambos quedan **alineados** con el DMARC de `d1sruptivos.com` (alineación relajada).

Fuentes: HighLevel Help Center, "How to Add a Domain and Verify DNS Record" (ruta *Settings → Email Services → Dedicated Domain & IP*, usar subdominio, Host solo con el prefijo, un solo DMARC por dominio) y "Manually Adding DNS Records for Dedicated Sending Domains" (5 registros: 2 TXT, 2 MX `mxa.mailgun.org`/`mxb.mailgun.org`, 1 CNAME).

### 3.2 Correo de respaldo del formulario (SMTP)

El servidor del sitio solo manda correo cuando GoHighLevel no recibió el lead: un aviso al equipo (`QUOTE_TO_EMAIL`) desde `QUOTE_FALLBACK_FROM`, que debe ser el **mismo buzón** con el que se autentica en SMTP (`SMTP_USER`). Proveedor por definir (Armando):

- **Opción A, Google Workspace (recomendada):** buzón `@d1sruptivos.com` (p. ej. `avisos@d1sruptivos.com`) por `smtp.gmail.com`. **No hay que agregar nada en DNS**: queda cubierto por el SPF del paso 1 y el DKIM `google._domainkey` del paso 2.
- **Opción B, buzón de Hostinger:** Hostinger Email exige que los **MX del dominio apunten a Hostinger** (`mx1.hostinger.com` / `mx2.hostinger.com`). Eso movería **todo** el correo del equipo fuera de Google, así que **no se recomienda** mientras el dominio use Google Workspace. Si algún día se eligiera (decisión de Armando), además de lo que pida Hostinger se agregaría:

  | Tipo | Host | Value | TTL |
  | --- | --- | --- | --- |
  | TXT (se **edita** el SPF del paso 1, no se crea otro) | `@` | `v=spf1 include:_spf.google.com include:_spf.mail.hostinger.com ~all` | Automatic |
  | CNAME Record | `hostingermail-a._domainkey` | `hostingermail-a.dkim.mail.hostinger.com` | Automatic |
  | CNAME Record | `hostingermail-b._domainkey` | `hostingermail-b.dkim.mail.hostinger.com` | Automatic |
  | CNAME Record | `hostingermail-c._domainkey` | `hostingermail-c.dkim.mail.hostinger.com` | Automatic |

  Los selectores `hostingermail-*` no chocan con `google._domainkey`. El DMARC de Hostinger **no** se agrega aparte: se usa el del paso 4.

Fuente: Hostinger Help Center, "Set up a domain for Hostinger Email manually" (MX, SPF `include:_spf.mail.hostinger.com`, DKIM con 3 CNAME `hostingermail-a/b/c`).

## 4. DMARC inicial (modo monitoreo)

Requisito: **esperar 48 h** después de crear SPF y DKIM (recomendación de Google).

1. Define el buzón que recibirá los reportes: `[PENDIENTE: buzón de reportes DMARC]`. Recomendación: un grupo o alias de Google Workspace dedicado (p. ej. `dmarc@d1sruptivos.com`), porque llegan muchos reportes automáticos en XML. Alternativa: un servicio gratuito de lectura de reportes (p. ej. Postmark DMARC, dmarcian, Valimail Monitor) que da su propia dirección `rua`.
2. Namecheap → **Host Records → Add New Record**:

   | Tipo | Host | Value | TTL |
   | --- | --- | --- | --- |
   | TXT Record | `_dmarc` | `v=DMARC1; p=none; rua=mailto:[PENDIENTE: buzón de reportes DMARC]; adkim=r; aspf=r` | Automatic |

   - `p=none`: **no bloquea nada**, solo pide reportes. Es seguro.
   - `adkim=r; aspf=r`: alineación relajada (permite subdominios como `envios.d1sruptivos.com`). Son los valores por defecto; se dejan explícitos para que sea legible.
   - Este registro cubre también a `envios.d1sruptivos.com`: no se crea un `_dmarc.envios`.

## 5. Plan para endurecer DMARC

| Cuándo | Value de `_dmarc` | Condición para avanzar |
| --- | --- | --- |
| Día 0 | `v=DMARC1; p=none; rua=mailto:...; adkim=r; aspf=r` | SPF y DKIM pasando |
| +2 a 4 semanas | `v=DMARC1; p=quarantine; pct=25; rua=mailto:...; adkim=r; aspf=r` | En los reportes, **todos** los remitentes legítimos (Google Workspace, GoHighLevel en `envios`, y Hostinger solo si se eligió) pasan SPF o DKIM alineado |
| +1-2 semanas más | `v=DMARC1; p=quarantine; rua=mailto:...; adkim=r; aspf=r` (100 %) | Sin quejas de correo perdido |
| Opcional, meses después | `p=reject` | Solo si todo lleva semanas limpio. Decisión de Armando |

Para cambiar: Namecheap → Host Records → lápiz en el TXT `_dmarc` → edita el valor → guardar. **Nunca** tengas dos registros `_dmarc`.

## 6. Verificación

### Con línea de comandos

Windows:

```powershell
nslookup -type=TXT d1sruptivos.com 8.8.8.8
nslookup -type=TXT google._domainkey.d1sruptivos.com 8.8.8.8
nslookup -type=TXT _dmarc.d1sruptivos.com 8.8.8.8
nslookup -type=MX d1sruptivos.com 8.8.8.8
nslookup -type=TXT envios.d1sruptivos.com 8.8.8.8
nslookup -type=MX envios.d1sruptivos.com 8.8.8.8
nslookup -type=TXT <selector>._domainkey.envios.d1sruptivos.com 8.8.8.8
nslookup -type=CNAME email.envios.d1sruptivos.com 8.8.8.8
```

macOS / Linux:

```bash
dig +short TXT d1sruptivos.com
dig +short TXT google._domainkey.d1sruptivos.com
dig +short TXT _dmarc.d1sruptivos.com
dig +short MX d1sruptivos.com
dig +short TXT envios.d1sruptivos.com
dig +short MX envios.d1sruptivos.com
dig +short TXT <selector>._domainkey.envios.d1sruptivos.com
dig +short CNAME email.envios.d1sruptivos.com
```

(`<selector>` = el que mostró GoHighLevel para el DKIM.)

Esperado:

- `d1sruptivos.com` TXT: **un** `v=spf1 include:_spf.google.com ~all` + los dos de Anthropic.
- `google._domainkey`: `v=DKIM1; k=rsa; p=...`.
- `_dmarc`: `v=DMARC1; p=none; ...`.
- MX del apex: los 5 de Google, **sin cambios**.
- `envios`: TXT `v=spf1 include:mailgun.org ~all` (o el que dio GHL) y MX `mxa.mailgun.org` / `mxb.mailgun.org`.
- `<selector>._domainkey.envios`: la clave de GHL. `email.envios`: CNAME a `mailgun.org`.
- En GoHighLevel → Dedicated Domain & IP: el dominio `envios.d1sruptivos.com` en estado verificado.

### Con herramientas web

- **MXToolbox**: <https://mxtoolbox.com/SuperTool.aspx>
  - `spf:d1sruptivos.com` → sin errores, "SPF Record Published", menos de 10 lookups.
  - `spf:envios.d1sruptivos.com` → "SPF Record Published".
  - `dkim:d1sruptivos.com:google` → "DKIM Record Published".
  - `dkim:envios.d1sruptivos.com:<selector>` → "DKIM Record Published".
  - `dmarc:d1sruptivos.com` → "DMARC Record Published".
  - `mx:d1sruptivos.com` → los 5 MX de Google.
- **Google Admin Toolbox CheckMX**: <https://toolbox.googleapps.com/apps/checkmx/> → `d1sruptivos.com`.

### Prueba real con mail-tester (criterio de la tarjeta: ≥ 9/10)

1. Abre <https://www.mail-tester.com> y copia la dirección temporal que te da.
2. **Correo del equipo** (cubre también el respaldo SMTP por Google Workspace): desde Gmail con una cuenta `@d1sruptivos.com`, envía a esa dirección un correo normal (asunto y 2-3 párrafos de texto real, firma; no solo "test").
3. Pulsa **Then check your score**. Revisa que SPF, DKIM y DMARC salgan en verde.
4. **Confirmación de GoHighLevel**: con el workflow publicado, llena `/cotizar` usando como correo una dirección **nueva** de mail-tester (la protección de 1 confirmación cada 24 h por contacto bloquea repetir la misma). Revisa la puntuación del correo que llegó.
5. **Correo de respaldo**: si se usa Google Workspace, ya quedó probado en el paso 2. Si se probara de punta a punta, pide a quien administre el sitio un envío de prueba en staging con GHL desactivado y `QUOTE_TO_EMAIL` = la dirección de mail-tester.
6. Si sale < 9, la propia página dice qué falta (lo más común: DKIM aún no activado, contenido muy corto o sin texto plano).

### Bandeja principal en Gmail y Outlook

Envía el formulario con una cuenta de Gmail y otra de Outlook/Hotmail como correo del prospecto. En la confirmación recibida, en Gmail: **⋮ → Mostrar original** → debe decir `SPF: PASS`, `DKIM: PASS` (con `envios.d1sruptivos.com`) y `DMARC: PASS`. Revisa que llegue a **Principal** (no Spam ni Promociones).

---

## 7. Pasos en Namecheap (bloque para copiar a la tarjeta)

> Namecheap → Domain List → d1sruptivos.com → Manage → Advanced DNS. Antes de tocar nada: captura de pantalla de toda la página. **No borres ni edites** los 5 MX de Google ni los 2 TXT `anthropic-domain-verification`. En "Host" escribe solo lo que dice la tabla (nunca `.d1sruptivos.com`). Valores sin comillas. TTL: Automatic.
>
> **Paso 1 (hoy). SPF.** Host Records → Add New Record: TXT · Host `@` · Value `v=spf1 include:_spf.google.com ~all`
>
> **Paso 2 (hoy). DKIM de Google.** admin.google.com → Apps → Google Workspace → Gmail → Autenticar correo electrónico → d1sruptivos.com → Generar registro nuevo (2048 bits, selector `google`). En Namecheap: TXT · Host `google._domainkey` · Value = el texto completo que da Google (`v=DKIM1; k=rsa; p=...`). Si Namecheap no lo acepta, generar de 1024 bits. Esperar a que se vea y pulsar "Iniciar autenticación" en Google.
>
> **Paso 3 (hoy). Subdominio de envío de GoHighLevel.** GoHighLevel → Settings → Email Services → Dedicated Domain & IP → + Add Domain → `envios.d1sruptivos.com` → Add & Verify (configuración manual). GHL muestra 5 registros; copiar sus valores exactos:
> - TXT · Host `envios` · Value `v=spf1 include:mailgun.org ~all` (o el que diga GHL)
> - TXT · Host `<selector>._domainkey.envios` · Value = clave DKIM de GHL
> - Mail Settings (Custom MX) → Add New Record: MX · Host `envios` · `mxa.mailgun.org` · prioridad 10 (o la de GHL)
> - Mail Settings (Custom MX) → Add New Record: MX · Host `envios` · `mxb.mailgun.org` · prioridad 10 (o la de GHL)
> - CNAME · Host `email.envios` · Value `mailgun.org` (o el que diga GHL)
>
> Si GHL muestra un DMARC para `envios`, no agregarlo. Esperar 15-30 min → en GHL, tres puntos junto al dominio → Verify domain (todo en verde). En el workflow de confirmación: From = `hola@envios.d1sruptivos.com` (o el que se elija), Reply-To = buzón del equipo.
>
> **Paso 4 (48 h después del paso 2). DMARC.** TXT · Host `_dmarc` · Value `v=DMARC1; p=none; rua=mailto:dmarc@d1sruptivos.com; adkim=r; aspf=r` (crear antes el grupo/alias `dmarc@d1sruptivos.com` en Google Workspace, o cambiarlo por el buzón elegido).
>
> **Paso 5 (2-4 semanas después). Endurecer.** Si los reportes muestran Google y GoHighLevel pasando: editar `_dmarc` a `v=DMARC1; p=quarantine; pct=25; rua=mailto:dmarc@d1sruptivos.com; adkim=r; aspf=r`; 1-2 semanas después quitar `pct=25`.
>
> **Comprobar:** mxtoolbox.com/SuperTool.aspx → `spf:d1sruptivos.com`, `dkim:d1sruptivos.com:google`, `dmarc:d1sruptivos.com`, `spf:envios.d1sruptivos.com` (todo "Published", sin errores); mail-tester.com ≥ 9/10 con un correo del equipo y con la confirmación del formulario.
>
> **Si algo sale mal:** borrar el registro nuevo desde Host Records / Mail Settings (bote de basura); en ~30 min vuelve a como estaba. Si se pierde correo tras `quarantine`, regresar `_dmarc` a `p=none`. Nunca borrar los MX de Google.

---

## Cómo revertir

- Cualquiera de estos registros se puede **borrar** desde Host Records o Mail Settings (bote de basura) y el dominio vuelve al estado anterior en ~30 min (TTL).
- Si tras subir a `p=quarantine` se pierde correo legítimo, regresa el valor de `_dmarc` a `p=none` (efecto inmediato al expirar el TTL) y revisa en los reportes qué remitente falla.
- Si el DKIM de Google da problemas, en el Admin console pulsa **Detener autenticación** y borra el TXT `google._domainkey`.
- Si el subdominio de GoHighLevel da problemas: borra en GoHighLevel el dominio `envios.d1sruptivos.com` (Dedicated Domain & IP) y luego sus 5 registros en Namecheap. Antes, pasa el workflow de confirmación a **Draft** para que no intente enviar con un dominio sin verificar.
- **Nunca** borres los MX de Google (host `@`) ni los TXT de Anthropic como parte de una reversa.

## Pendientes humanos de esta guía

- [ ] `[PENDIENTE: buzón de reportes DMARC]` (sugerido: grupo `dmarc@d1sruptivos.com`).
- [ ] Generar DKIM en Google Admin console (requiere super administrador).
- [ ] Alta de `envios.d1sruptivos.com` en GoHighLevel (Dedicated Domain & IP) y sus 5 registros en Namecheap.
- [ ] `[PENDIENTE: remitente de la confirmación]` en el subdominio (p. ej. `hola@envios.d1sruptivos.com`) y Reply-To del equipo.
- [ ] Definir el proveedor del correo de respaldo SMTP (recomendado: Google Workspace, sin cambios de DNS) y el buzón `QUOTE_FALLBACK_FROM` / `SMTP_USER`.
- [ ] Programar la revisión de reportes DMARC a las 2-4 semanas para subir a `quarantine`.
