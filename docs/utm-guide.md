# Guía de UTMs · D1SRUPTIVOS

Para que GA4 atribuya bien cada visita y cada `generate_lead`, **todo enlace al sitio que publiquemos fuera de él** (anuncios, bio de redes, WhatsApp, correos, CRM) lleva UTMs con esta convención. Compártela con quien publique campañas.

## Reglas

1. **Siempre minúsculas** y **kebab-case** (palabras separadas por guion `-`). Sin espacios, acentos, ñ ni mayúsculas. GA4 distingue mayúsculas: `Instagram` e `instagram` serían dos fuentes distintas.
2. Los tres obligatorios: `utm_source`, `utm_medium`, `utm_campaign`. `utm_content` es recomendado para distinguir piezas/anuncios; `utm_term` solo para palabras clave de búsqueda.
3. `utm_medium` usa **solo** los valores de la tabla de abajo (son los que GA4 reconoce en sus agrupaciones de canales por defecto).
4. `utm_campaign`: `<objetivo>-<tema>-<aaaa-mm>`, p. ej. `leads-branding-2026-10`. El mismo nombre en todos los canales de una misma campaña.
5. `utm_content`: describe la pieza: `<formato>-<variante>`, p. ej. `reel-testimonio-a`, `carrusel-casos-b`, `link-bio`.
6. Destino: preferir `https://www.d1sruptivos.com/...` (con `www`, la URL canónica) para evitar una redirección que en algunos casos pierde parámetros.
7. **Nunca** UTMs en enlaces internos del sitio (de una página nuestra a otra): reinician la sesión y rompen la atribución.
8. **Nunca** datos personales en UTMs (nombres, emails, teléfonos del prospecto).

### Valores permitidos

| `utm_source` | `utm_medium` | Uso |
| --- | --- | --- |
| `instagram` | `social` | Publicaciones orgánicas, historias, bio |
| `facebook` | `social` | Publicaciones orgánicas en Facebook |
| `instagram` / `facebook` | `paid-social` | Anuncios de Meta Ads (según dónde se muestre) |
| `google` | `cpc` | Google Ads (Búsqueda) |
| `google` | `display` | Google Ads (Display / YouTube) |
| `whatsapp` | `messaging` | Enlaces compartidos por WhatsApp (chats, estados, difusión) |
| `newsletter` | `email` | Boletín / campañas de email masivo |
| `gohighlevel` | `email` | Correos automáticos enviados desde GoHighLevel |
| `gohighlevel` | `sms` | SMS enviados desde GoHighLevel |
| `behance` | `referral` | Enlace desde el perfil/proyectos de Behance |

> `paid-social` agrupa en el canal *Paid Social* de GA4 (coincide con su regla `^(.*cp.*|ppc|retargeting|paid.*)$`). `messaging` no tiene canal propio en GA4 (puede quedar en *Organic Social* o *Unassigned* según la lista de fuentes de Google); si se quiere un canal “WhatsApp” separado, crear un **grupo de canales personalizado** en GA4 (Administrar → Visualización de datos → Grupos de canales) con la condición `Fuente de la sesión = whatsapp`.

## Ejemplos

| Canal | URL |
| --- | --- |
| Instagram (bio) | `https://www.d1sruptivos.com/?utm_source=instagram&utm_medium=social&utm_campaign=perfil-bio&utm_content=link-bio` |
| Instagram (historia orgánica) | `https://www.d1sruptivos.com/portafolio/sunflower-garden?utm_source=instagram&utm_medium=social&utm_campaign=casos-sunflower-2026-10&utm_content=historia-a` |
| Facebook (publicación orgánica) | `https://www.d1sruptivos.com/?utm_source=facebook&utm_medium=social&utm_campaign=marca-lanzamiento-sitio-2026-10&utm_content=post-lanzamiento` |
| Meta Ads (Instagram) | `https://www.d1sruptivos.com/cotizar?utm_source=instagram&utm_medium=paid-social&utm_campaign=leads-branding-2026-10&utm_content=reel-testimonio-a` |
| Meta Ads (con parámetros dinámicos) | `https://www.d1sruptivos.com/cotizar?utm_source={{site_source_name}}&utm_medium=paid-social&utm_campaign={{campaign.name}}&utm_content={{ad.name}}` — los nombres de campaña y anuncio en Meta también deben ir en minúsculas kebab-case. `{{site_source_name}}` devuelve `ig`, `fb`, `msg` o `an`: si se usa, documentarlo y no mezclarlo con `instagram`/`facebook` en la misma campaña. |
| Google Ads (Búsqueda) | `https://www.d1sruptivos.com/cotizar?utm_source=google&utm_medium=cpc&utm_campaign=leads-desarrollo-web-2026-10&utm_term={keyword}&utm_content={creative}` — con **etiquetado automático (gclid) activo**, GA4 vinculado a Google Ads usa el `gclid`; las UTMs quedan como respaldo. |
| WhatsApp (difusión / estado) | `https://www.d1sruptivos.com/portafolio/sunflower-garden?utm_source=whatsapp&utm_medium=messaging&utm_campaign=casos-sunflower-2026-10&utm_content=difusion-clientes` |
| Email / newsletter | `https://www.d1sruptivos.com/?utm_source=newsletter&utm_medium=email&utm_campaign=newsletter-2026-10&utm_content=boton-principal` |
| GoHighLevel (correo de seguimiento) | `https://www.d1sruptivos.com/cotizar?utm_source=gohighlevel&utm_medium=email&utm_campaign=seguimiento-cotizacion&utm_content=correo-dia-3` |
| GoHighLevel (SMS) | `https://www.d1sruptivos.com/cotizar?utm_source=gohighlevel&utm_medium=sms&utm_campaign=reactivacion-leads-2026-10&utm_content=sms-a` |

Los nombres de campaña de los ejemplos son ilustrativos: usar los de cada campaña real.

## Errores comunes

| Error | Por qué está mal | Correcto |
| --- | --- | --- |
| `utm_source=Instagram` | Mayúsculas: GA4 lo cuenta aparte de `instagram`. | `utm_source=instagram` |
| `utm_medium=Social Media` / `redes` | Espacios y valor fuera de la lista: cae en *Unassigned*. | `utm_medium=social` |
| `utm_medium=paid` para Meta Ads con `utm_source=ig` | Fuente inconsistente con el resto de campañas. | `utm_source=instagram&utm_medium=paid-social` |
| `utm_campaign=Promo Octubre!!` | Espacios, mayúsculas y signos. | `utm_campaign=promo-2026-10` |
| UTMs en el menú o botones internos del sitio | Reinicia la sesión; el lead se atribuye a la UTM interna. | Sin UTMs en enlaces internos. |
| Solo `utm_source` | Sin `medium` ni `campaign` GA4 no clasifica bien el canal. | Siempre los 3 obligatorios. |
| `utm_content=juan-perez` | Datos personales en la URL (llegan a GA4 y a logs). | Describir la pieza, no a la persona. |
| `?utm_source=...` después de `#ancla` | Lo que va tras `#` no llega a GA4. | `https://www.d1sruptivos.com/?utm_source=...#portafolio` |
| Acortador que elimina parámetros | Se pierden las UTMs. | Probar el enlace corto y verificar en GA4 › Tiempo real. |

## Cómo comprobar un enlace

1. Abrir el enlace en una ventana privada y **Aceptar** cookies de analítica.
2. GA4 → Informes → **Tiempo real** → tarjeta “Usuarios por Fuente/medio de la sesión” (o “Primera fuente de usuario”): debe salir `instagram / social`, etc.
3. Para generar enlaces sin errores, se puede usar el [Campaign URL Builder](https://ga-dev-tools.google/campaign-url-builder/) respetando esta convención.
