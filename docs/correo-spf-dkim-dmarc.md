# Autenticación de correo de `d1sruptivos.com`: SPF, DKIM y DMARC

Guía para Armando (cuenta de Namecheap y super administrador de Google Workspace). Objetivo de la tarjeta:

> mail-tester ≥ 9/10 y los correos del formulario llegan a bandeja principal en Gmail y Outlook.

## Lo importante en 4 líneas

- **Se puede hacer YA**, en Namecheap, sin esperar al lanzamiento: estos registros son de correo y **no afectan al sitio web** (ni al actual ni al nuevo).
- **Mejora también el correo actual del equipo** (Google Workspace): hoy el dominio **no tiene SPF, DKIM ni DMARC** (verificado el 30 sep 2026), así que Gmail, Outlook y Yahoo pueden marcar como spam lo que manda el equipo. Desde 2024, Google y Yahoo exigen SPF/DKIM y DMARC a quien envía mucho correo.
- **No se tocan los MX** de Google ni los dos TXT `anthropic-domain-verification-...`.
- Orden: **SPF → DKIM de Google → (Resend cuando backend-forms lo active) → esperar 48 h → DMARC `p=none` → 2-4 semanas → `p=quarantine`**.

---

## 0. Estado actual (30 sep 2026)

| Tipo | Host | Valor | ¿Se toca? |
| --- | --- | --- | --- |
| MX | `@` | `aspmx.l.google.com` (1), `alt1.aspmx.l.google.com` (5), `alt2.aspmx.l.google.com` (5), `aspmx2.googlemail.com` (10), `aspmx3.googlemail.com` (10) | **NO** |
| TXT | `@` | `anthropic-domain-verification-a8pc5x=...` | **NO** |
| TXT | `@` | `anthropic-domain-verification-34pm09=...` | **NO** |
| TXT SPF | `@` | (no existe) | Se crea (paso 1) |
| TXT DKIM | `google._domainkey` | (no existe) | Se crea (paso 2) |
| TXT DMARC | `_dmarc` | (no existe) | Se crea (paso 4) |

Remitentes que usarán el dominio:

| Remitente | Para qué | Cómo se autentica |
| --- | --- | --- |
| Google Workspace | Correo del equipo | SPF en el apex + DKIM `google._domainkey` |
| Resend | Correos del formulario `/cotizar` (lo implementa backend-forms) | Subdominio de envío propio `send.d1sruptivos.com` (MX + SPF) + DKIM `resend._domainkey` |
| GoHighLevel / LeadConnector | CRM (posibles correos de seguimiento) | **Pendiente humano**: confirmar si enviará con el dominio (ver paso 3.2) |

### Dónde se edita en Namecheap

Namecheap → **Domain List** → `d1sruptivos.com` → **Manage** → pestaña **Advanced DNS**:

- **Host Records**: aquí van los TXT (SPF, DKIM, DMARC) y CNAME.
- **Mail Settings**: aquí están los MX (debe seguir en **Custom MX** con los 5 de Google). Solo se agrega aquí el MX de Resend (paso 3.1), **sin modificar ni borrar las filas de Google**.

Reglas al capturar en Namecheap:

- En **Host** se escribe solo la parte izquierda: `@`, `_dmarc`, `google._domainkey`, `send`. **Nunca** `send.d1sruptivos.com` (Namecheap le agregaría el dominio otra vez).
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
- **Resend NO va en este SPF**: Resend usa su propio subdominio de envío (`send.d1sruptivos.com`) con su propio SPF (paso 3.1). Agregar `include:amazonses.com` al apex sería innecesario.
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

### 3.1 Resend (correo del formulario)

Se hace cuando `backend-forms` integre Resend y Armando cree la cuenta. **Pendiente humano** (cuenta de Resend).

1. Resend → **Domains → Add Domain** → `d1sruptivos.com` → región **North Virginia (us-east-1)** (la predeterminada; sirve bien para México).
2. Resend muestra en la pestaña **Records** algo como esto. **Copia los valores exactos de Resend**; los de la tabla son de ejemplo:

   | Dónde en Namecheap | Tipo | Host | Value (ejemplo, usar el de Resend) | Prioridad | TTL |
   | --- | --- | --- | --- | --- | --- |
   | **Mail Settings** (Custom MX) → Add New Record | MX | `send` | `feedback-smtp.us-east-1.amazonses.com` | `10` (o la que diga Resend) | Automatic |
   | Host Records | TXT | `send` | `v=spf1 include:amazonses.com ~all` | | Automatic |
   | Host Records | TXT | `resend._domainkey` | `p=MIGfMA0...` (clave que da Resend) | | Automatic |

   - El MX de `send` se **agrega** como fila nueva en Mail Settings. **Las 5 filas de Google (host `@`) no se modifican.** En Namecheap la columna de prioridad no tiene título: es la columna vacía después de Value.
   - Este MX en `send` solo sirve para recibir rebotes y quejas de Resend; **no cambia a dónde llega el correo del equipo**.
3. En Resend pulsa **Verify DNS Records**. Debe quedar **Verified**.
4. Con esto, Resend envía con remitente `@d1sruptivos.com` (p. ej. `[PENDIENTE: remitente del formulario, p. ej. no-reply@d1sruptivos.com]`), firma DKIM con `d1sruptivos.com` y usa `send.d1sruptivos.com` como dominio de retorno. Ambos quedan **alineados** con DMARC (alineación relajada).

> Alternativa que recomienda Resend: dar de alta un subdominio (p. ej. `notificaciones.d1sruptivos.com`) en lugar del dominio raíz, para aislar la reputación del correo transaccional. En ese caso los hosts serían `send.notificaciones` y `resend._domainkey.notificaciones`. Decisión de Armando con backend-forms; cualquiera de las dos opciones funciona con este SPF y DMARC.

Fuente: Resend Docs, "Namecheap" (registros MX/TXT en `send`, DKIM en `resend._domainkey`, MX en Mail Settings, host sin el dominio).

### 3.2 GoHighLevel / LeadConnector (Pendiente humano)

**Por confirmar:** ¿GoHighLevel va a mandar correos (seguimientos, campañas) con remitente `@d1sruptivos.com`?

- **Si NO**: no se hace nada.
- **Si SÍ**: en la configuración de correo de GoHighLevel (LC Email, opción de **dominio de envío dedicado**; la ruta exacta del menú está por confirmar en la cuenta) se da de alta, normalmente sobre un **subdominio**. GoHighLevel muestra los registros (TXT/MX/CNAME) que hay que copiar a Namecheap. Reglas:
  - Si los registros van en un subdominio, se agregan tal cual y **no tocan** el SPF del apex.
  - Si GoHighLevel pidiera un `include:` en el SPF del apex, se **agrega dentro del registro único** del paso 1 (nunca un segundo SPF): `v=spf1 include:_spf.google.com include:[PENDIENTE: include de GoHighLevel] ~all`.
  - Verifica que su DKIM firme con `d1sruptivos.com` (o el subdominio) para pasar DMARC.

Hazlo **antes** de subir DMARC a `quarantine` (paso 5); si no, los correos de GoHighLevel sin autenticar podrían irse a spam.

## 4. DMARC inicial (modo monitoreo)

Requisito: **esperar 48 h** después de crear SPF y DKIM (recomendación de Google).

1. Define el buzón que recibirá los reportes: `[PENDIENTE: buzón de reportes DMARC]`. Recomendación: un grupo o alias de Google Workspace dedicado (p. ej. `dmarc@d1sruptivos.com`), porque llegan muchos reportes automáticos en XML. Alternativa: un servicio gratuito de lectura de reportes (p. ej. Postmark DMARC, dmarcian, Valimail Monitor) que da su propia dirección `rua`.
2. Namecheap → **Host Records → Add New Record**:

   | Tipo | Host | Value | TTL |
   | --- | --- | --- | --- |
   | TXT Record | `_dmarc` | `v=DMARC1; p=none; rua=mailto:[PENDIENTE: buzón de reportes DMARC]; adkim=r; aspf=r` | Automatic |

   - `p=none`: **no bloquea nada**, solo pide reportes. Es seguro.
   - `adkim=r; aspf=r`: alineación relajada (permite subdominios como `send.d1sruptivos.com`). Son los valores por defecto; se dejan explícitos para que sea legible.

## 5. Plan para endurecer DMARC

| Cuándo | Value de `_dmarc` | Condición para avanzar |
| --- | --- | --- |
| Día 0 | `v=DMARC1; p=none; rua=mailto:...; adkim=r; aspf=r` | SPF y DKIM pasando |
| +2 a 4 semanas | `v=DMARC1; p=quarantine; pct=25; rua=mailto:...; adkim=r; aspf=r` | En los reportes, **todos** los remitentes legítimos (Google, Resend, GoHighLevel si aplica) pasan SPF o DKIM alineado |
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
nslookup -type=TXT send.d1sruptivos.com 8.8.8.8
nslookup -type=MX send.d1sruptivos.com 8.8.8.8
nslookup -type=TXT resend._domainkey.d1sruptivos.com 8.8.8.8
```

macOS / Linux:

```bash
dig +short TXT d1sruptivos.com
dig +short TXT google._domainkey.d1sruptivos.com
dig +short TXT _dmarc.d1sruptivos.com
dig +short MX d1sruptivos.com
dig +short TXT send.d1sruptivos.com
dig +short MX send.d1sruptivos.com
dig +short TXT resend._domainkey.d1sruptivos.com
```

Esperado:

- `d1sruptivos.com` TXT: **un** `v=spf1 include:_spf.google.com ~all` + los dos de Anthropic.
- `google._domainkey`: `v=DKIM1; k=rsa; p=...`.
- `_dmarc`: `v=DMARC1; p=none; ...`.
- MX del apex: los 5 de Google, **sin cambios**.

### Con herramientas web

- **MXToolbox**: <https://mxtoolbox.com/SuperTool.aspx>
  - `spf:d1sruptivos.com` → sin errores, "SPF Record Published", menos de 10 lookups.
  - `dkim:d1sruptivos.com:google` → "DKIM Record Published".
  - `dmarc:d1sruptivos.com` → "DMARC Record Published".
  - `mx:d1sruptivos.com` → los 5 MX de Google.
- **Google Admin Toolbox CheckMX**: <https://toolbox.googleapps.com/apps/checkmx/> → `d1sruptivos.com`.

### Prueba real con mail-tester (criterio de la tarjeta: ≥ 9/10)

1. Abre <https://www.mail-tester.com> y copia la dirección temporal que te da.
2. **Correo del equipo**: desde Gmail con una cuenta `@d1sruptivos.com`, envía a esa dirección un correo normal (asunto y 2-3 párrafos de texto real, firma; no solo "test").
3. Pulsa **Then check your score**. Revisa que SPF, DKIM y DMARC salgan en verde.
4. **Correo del formulario** (cuando Resend esté activo): pon la dirección de mail-tester como destinatario de prueba del formulario (o pide a backend-forms un envío de prueba) y repite.
5. Si sale < 9, la propia página dice qué falta (lo más común: DKIM aún no activado, contenido muy corto o sin texto plano).

### Bandeja principal en Gmail y Outlook

Envía el correo del formulario a una cuenta de Gmail y a una de Outlook/Hotmail. En Gmail: **⋮ → Mostrar original** → debe decir `SPF: PASS`, `DKIM: PASS` y `DMARC: PASS`. Revisa que llegue a **Principal** (no Spam ni Promociones).

---

## Cómo revertir

- Cualquiera de estos registros se puede **borrar** desde Host Records (bote de basura) y el dominio vuelve al estado anterior en ~30 min (TTL).
- Si tras subir a `p=quarantine` se pierde correo legítimo, regresa el valor de `_dmarc` a `p=none` (efecto inmediato al expirar el TTL) y revisa en los reportes qué remitente falla.
- Si el DKIM de Google da problemas, en el Admin console pulsa **Detener autenticación** y borra el TXT `google._domainkey`.
- **Nunca** borres los MX de Google ni los TXT de Anthropic como parte de una reversa.

## Pendientes humanos de esta guía

- [ ] `[PENDIENTE: buzón de reportes DMARC]`.
- [ ] Generar DKIM en Google Admin console (requiere super administrador).
- [ ] Cuenta de Resend + alta del dominio (cuando backend-forms lo pida) y `[PENDIENTE: remitente del formulario]`.
- [ ] Confirmar si GoHighLevel enviará con el dominio y, si sí, sus registros.
- [ ] Programar la revisión de reportes DMARC a las 2-4 semanas para subir a `quarantine`.
