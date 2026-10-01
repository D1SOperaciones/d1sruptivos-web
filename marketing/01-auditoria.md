# 01 · Auditoría de marketing y conversión del sitio D1SRUPTIVOS

> Autor: marketing-lead · Fecha: 2026-09-30 · Estado: propuesta para aprobación de Armando.
> Método: lectura del contenido real en el código (no del sitio desplegado). Las rutas `archivo:línea` son relativas a `web/src/`.
> Convención: todo lo que no está confirmado lleva **`[VALIDAR CON CLIENTE]`** (dato del cliente) o **`[VALIDAR CON ARMANDO]`** (dato interno de la agencia).

---

## 0. Resumen ejecutivo

1. **El Hero no dice qué hace D1SRUPTIVOS.** El H1 es solo el nombre de la marca y el subtítulo es el tagline. Quien llega por un anuncio o por Google tarda más de 5 segundos en entender que somos una agencia de branding, marketing y web, y para quién trabajamos.
2. **El formulario simula el envío y además confirma "¡Cotización enviada!".** Hoy cada lead que llegue **se pierde** y el prospecto cree que sí nos llegó. Es el bloqueante número uno para lanzar.
3. **La prueba social está casi toda sin validar.** Los 3 testimonios del Home, el testimonio de Sunflower en su caso y las cifras de Sunflower ("+150%", ventas mensuales, meta de $20M) no tienen confirmación del cliente. Además se muestran con 5 estrellas, como si fueran reseñas.
4. **Hay placeholders visibles para el usuario** en `/equipo` (bios, citas y redes con texto `[PENDIENTE]`) y en la galería de cada caso (siempre queda al menos un `[PLACEHOLDER]`).
5. **Lo que vendemos no coincide con lo que mostramos.** El equipo tiene Google Ads, Meta Ads (media buyer) y edición de video, y el caso estrella vende Meta/TikTok Ads y email marketing, pero ni la sección de Servicios ni las opciones del formulario mencionan pauta, video ni email.

---

## 1. Claridad de la propuesta de valor (prueba de 5 segundos)

### Lo que ve el usuario hoy (Hero, `components/Hero.tsx`)

| Elemento | Texto real | Ubicación |
|---|---|---|
| H1 | "D1SRUPTIVOS" (con el "1" en azul) | `components/Hero.tsx:59-61` |
| Subtítulo | "Te impulsamos al éxito" | `components/Hero.tsx:65-67` |
| Párrafo | "En D1SRUPTIVOS creemos que las marcas con visión necesitan estrategias disruptivas para destacar en un mercado competitivo. Impulsamos tu negocio al éxito con soluciones creativas, medibles y hechas a tu medida." | `components/Hero.tsx:71-76` |
| CTA primario / secundario | "Cotiza tu proyecto →" / "Ver portafolio" | `components/Hero.tsx:81-95` |
| Confianza | "Marcas que confían en nosotros" + marquesina de logos | `components/Hero.tsx:100-103` |

### Calificación: **2 / 5**

| Pregunta | ¿Se entiende en 5 s? | Por qué |
|---|---|---|
| ¿Qué hace? | ❌ No | En ningún texto visible del Hero aparecen las palabras "agencia", "marketing", "branding", "sitio web" ni "publicidad". "Estrategias disruptivas" y "soluciones creativas" son abstractas. |
| ¿Para quién? | ❌ No | "Marcas con visión" no deja que nadie se reconozca. Los casos reales son PyMEs y marcas en crecimiento (floristerías, ferretería, e-commerce, salud, industria), pero el Hero no lo dice. |
| ¿Por qué elegirla? | 🟡 Parcial | La marquesina de logos sí aporta confianza (es el mejor activo del Hero), pero los logos están al 50 % de opacidad (`components/ClientMarquee.tsx:24`) y no hay ningún diferenciador concreto (un sistema integral, acompañamiento continuo, tiempo con clientes). |

**Diagnóstico:** el Hero está diseñado como portada de marca (logo grande, tagline) y no como página de captación. El H1 se lo lleva el nombre, que ya está en el Nav (`components/Nav.tsx:22-24`), así que se desperdicia el texto con más peso visual y de SEO. Además, el párrafo del Hero se repite casi palabra por palabra en "Sobre nosotros" (`components/About.tsx:44-47`), y esa redundancia le quita espacio a mensajes que sí diferencian.

### Propuesta de copy, Hero (regla 7)

El wordmark "D1SRUPTIVOS" se queda como elemento visual o "eyebrow" (no como H1), y "Te impulsamos al éxito" se queda como firma de marca encima o debajo del H1.

**Principal (claridad + resultado)**
- **H1:** "Branding, marketing digital y sitios web que hacen crecer tu negocio"
- **Subtítulo:** "Somos una agencia digital en Monterrey. Ayudamos a PyMEs y marcas en crecimiento a convertir su presencia digital en clientes, con estrategia, creatividad y métricas claras." `[VALIDAR CON ARMANDO: "Monterrey" como sede principal, según el footer]`
- **Por qué:** responde en una sola lectura el qué (3 servicios ancla), el para quién (PyMEs y marcas en crecimiento) y el para qué (clientes), sin prometer cifras.

**Alternativa A (dolor / sistema)**
- **H1:** "Que tus ventas no dependan del boca a boca"
- **Subtítulo:** "En D1SRUPTIVOS construimos tu marca, tu sitio y tus campañas como un solo sistema para atraer clientes todo el año."
- **Por qué:** retoma el dolor que aparece en los casos reales (Sunflower y Romero dependían de recomendaciones, `lib/data.ts:196-198` y `lib/data.ts:254`) y conecta mejor con un dueño de PyME que con un director de marketing.

**Alternativa B (SEO local / búsqueda)**
- **H1:** "Agencia de marketing digital y branding en Monterrey"
- **Subtítulo:** "Estrategia, diseño, sitios web y publicidad en Meta y Google para marcas que quieren crecer en serio." `[VALIDAR CON ARMANDO: ciudad y que Google Ads se ofrezca como servicio]`
- **Por qué:** coincide con la búsqueda literal de quien busca agencia ("agencia de marketing digital en [ciudad]") y refuerza el SEO local. Es la menos emotiva, por eso conviene más para tráfico orgánico que para tráfico de anuncios.

**Recomendación:** lanzar con la Principal y hacer una prueba A/B contra la Alternativa A en las landing de Meta Ads (hipótesis: el ángulo de dolor sube el CTR del CTA en tráfico frío).

### Propuesta de copy, CTA principal (regla 7)

Hoy: "Cotiza tu proyecto" (`components/Hero.tsx:85`, `components/Nav.tsx:41`) y "Comenzar proyecto" (`components/CtaFinal.tsx:29`, `components/Footer.tsx:98`). Dos textos distintos para la misma acción diluyen la medición y el mensaje.

| Versión | Texto del botón | Microcopy bajo el botón | Por qué |
|---|---|---|---|
| **Principal** | "Solicita tu propuesta" | "Sin compromiso. Te respondemos en menos de 24 h hábiles." `[VALIDAR CON ARMANDO: tiempo de respuesta real]` | "Propuesta" suena a algo hecho a la medida y de valor; "cotizar" suena a precio y atrae a quien solo compara costos. El microcopy reduce la ansiedad. |
| Alternativa A | "Agenda una llamada de diagnóstico" | "30 minutos para revisar tu marca, sin costo." `[VALIDAR CON ARMANDO: si se ofrece y la duración]` | El brief ya la proponía ("Agenda una llamada", `Brief_Web_D1SRUPTIVOS.md:62`). Es menos compromiso para el prospecto B2B que todavía no sabe qué necesita. Requiere calendario (Pendiente humano). |
| Alternativa B | "Quiero hacer crecer mi marca" | "Cuéntanos tu proyecto en 2 minutos." | Es un CTA en primera persona y orientado al beneficio, que suele subir el CTR en tráfico de anuncios. Es menos claro sobre lo que pasa después, por eso necesita microcopy. |

Usar **un solo texto** en Nav, Hero, CtaFinal, Footer, `/equipo` y casos, para que el evento `cta_click` sea comparable.

---

## 2. Jerarquía y CTAs por página

### 2.1 Home (`app/page.tsx:11-16`): Hero → Sobre nosotros → Servicios → Portafolio → Testimonios → CTA final (Nav y Footer vienen del layout)

| # | Sección | Qué funciona | Problemas | Recomendación |
|---|---|---|---|---|
| 0 | **Nav** (`components/Nav.tsx`) | CTA azul fijo y siempre visible (`:37-42`, `:71-77` en mobile). | El orden "Servicios, Portafolio, Nosotros" no sigue el orden de la página (Nosotros va primero). | Ordenar como la página o priorizar "Casos" y "Servicios". Unificar el texto del CTA. |
| 1 | **Hero** (`components/Hero.tsx`) | Hay un CTA primario y uno secundario bien jerarquizados, y logos de clientes desde el primer pantallazo. | Ver sección 1: el H1 es el nombre de la marca y no hay propuesta de valor. Los logos se ven al 50 % de opacidad. | Copy de la sección 1. Subir la opacidad de los logos (pasa a frontend-engineer). |
| 2 | **Sobre nosotros** (`components/About.tsx`) | Los 4 pilares (`:3-20`) están bien escritos y son creíbles. | El párrafo `:44-47` repite el Hero. "Resultados medibles" (`:13-14`) es una promesa que el sitio solo sostiene con un caso. No tiene CTA ni datos verificables (año de fundación, número de clientes, ciudad). | Cambiar el párrafo por "cómo trabajamos" (proceso en 3-4 pasos) o por la historia breve de la agencia. Agregar hechos verificables: "Desde 2020" (`components/Footer.tsx:5`) `[VALIDAR CON ARMANDO]`. |
| 3 | **Servicios** (`components/Services.tsx`, `lib/data.ts:8-37`) | Son 7 tarjetas claras y escaneables. El subtítulo "de invisible a D1SRUPTIVA" (`:23-24`) tiene personalidad. | Faltan servicios que sí se venden: **Meta Ads / Google Ads (pauta)**, **edición de video**, **email marketing** (ver roles del equipo en `lib/data.ts:117,125,157` y servicios de Sunflower en `lib/data.ts:178-187`). Las descripciones hablan de herramientas ("Photoshop e Illustrator", `lib/data.ts:23`) y no de resultados. No tiene CTA. | Reagrupar en 3-4 familias orientadas a resultado (Marca · Web · Publicidad y redes · Contenido y video), cada una con "Cotizar este servicio" que preseleccione el checkbox en `/cotizar`. |
| 4 | **Portafolio** (`components/Portfolio.tsx`) | Los 7 casos reales tienen logo, foto y link a detalle (`:33-35`), con un CTA por tarjeta: "Ver caso completo" (`:63-64`). | El título "Casos de éxito" y "Marcas reales con las que hemos construido resultados reales" (`:23-26`) prometen resultados que solo Sunflower muestra. Las etiquetas "Ai", "Ps", "Figma", "Meta" (`lib/data.ts:1`) son jerga de herramientas que el prospecto no entiende. No hay CTA al cerrar la sección. | Mostrar Sunflower como caso destacado (tarjeta grande con 1 cifra **validada**). Cambiar las etiquetas por servicios ("Branding", "Sitio web", "Publicidad"). Agregar un CTA al final: "¿Tu marca es la siguiente? → Solicita tu propuesta". |
| 5 | **Testimonios** (`components/Testimonials.tsx`) | La sección existe y está en un buen lugar (después de la prueba visual). | Las **3 citas son borradores sin validar** (`:3-19`), atribuidas solo a la marca, sin persona, cargo ni foto. Las 5 estrellas (`:45-49`) parecen calificación de reseña aunque no exista ninguna. No tienen el marcador `TODO(contenido)` que exige `CLAUDE.md`. | Ver sección 3. **No publicar hasta validar.** Si no se validan antes del lanzamiento, ocultar la sección. |
| 6 | **CTA final** (`components/CtaFinal.tsx`) | La cita de marca y el CTA claro siguen el brief (`Brief_Web_D1SRUPTIVOS.md:96-98`). | "Comenzar proyecto" (`:29`) no coincide con el CTA del Hero. Solo hay una vía de contacto y ninguna alternativa de baja fricción (WhatsApp). | Unificar el CTA. Agregar un enlace secundario: "o escríbenos por WhatsApp" (pasa a frontend-engineer con mensaje prellenado). |
| 7 | **Footer** (`components/Footer.tsx`) | Tiene datos de contacto reales, redes y CTA. "Llevando marcas al siguiente nivel desde 2020" (`:23-26`) es un buen ancla de experiencia. | El correo es **@gmail.com** (`:6`), lo que resta credibilidad en B2B. El año 2020 (`:5`), el teléfono (`:7`) y la ubicación (`:8`) siguen sin validar. | Correo con dominio propio (Pendiente humano). Validar los datos `[VALIDAR CON ARMANDO]`. |

### 2.2 `/cotizar` (`app/cotizar/page.tsx`, `app/cotizar/QuoteForm.tsx`)

**Jerarquía:** H1 "Cotiza tu proyecto" (`page.tsx:24-26`), subtítulo de expectativa (`page.tsx:27-30`) y formulario. No hay ningún elemento de confianza en la página: ni logos, ni testimonio validado, ni "qué pasa después", ni tiempo de respuesta, ni vía alternativa de contacto.

**Inventario del formulario:**

| Campo | Tipo | ¿Obligatorio? | Mensaje de error | Fricción |
|---|---|---|---|---|
| Nombre completo | text | Sí (`QuoteForm.tsx:59`) | "Cuéntanos tu nombre completo." | Baja |
| Empresa / marca | text | **Sí** (`:60`) | "¿Cómo se llama tu empresa o marca?" | **Media**: frena a emprendedores sin marca todavía. Conviene hacerlo opcional. |
| Email | email | Sí + formato (`:61-65`) | "Necesitamos un email…" / "Ese email no parece válido." | Baja. Buenos mensajes. |
| Teléfono / WhatsApp | tel | Sí (`:66`) | "Déjanos un teléfono o WhatsApp." | Baja-media. El placeholder "+52 33…" (`:137`) es lada de Guadalajara y la agencia está en Monterrey (81). |
| Servicios | checkboxes (7) | Sí, mínimo 1 (`:67`) | "Selecciona al menos un servicio." | Media: las opciones (`lib/data.ts:365-373`) no incluyen **publicidad (Meta/Google Ads), video ni email marketing**. Falta "No estoy seguro, necesito asesoría". |
| Presupuesto | select | No (`:165`) | — | Baja. Los rangos (`:26-32`) son de Armando: `[VALIDAR CON ARMANDO]`. La opción "Prefiero platicarlo primero" está bien. |
| Mensaje | textarea | **Sí** (`:68`) | "Cuéntanos brevemente sobre tu proyecto." | **Media-alta**: el campo abierto obligatorio es el que más abandono genera. Conviene hacerlo opcional o guiarlo con una pregunta concreta. |

- **Total:** 7 bloques, **6 obligatorios**. Para un primer contacto B2B es aceptable, pero se puede bajar a 4 obligatorios (nombre, email, teléfono, servicio) sin perder calidad del lead.
- **Validación:** solo al enviar (`QuoteForm.tsx:74-76`), sin validación en línea. Los mensajes están bien escritos, en tono cercano.
- **Al enviar:** se espera 1.2 s y se muestra el estado de éxito (`QuoteForm.tsx:78-81`). **No se envía nada.** El mensaje de éxito dice "¡Cotización enviada!" (`:87-89`), y eso es inexacto dos veces: no se envió y no es una cotización, es una solicitud. Tampoco existe un estado de error.
- **Privacidad:** no hay casilla ni leyenda de aviso de privacidad. Es necesario antes de captar datos personales (estructura para el abogado, no texto definitivo).
- **Microcopy propuesto para el estado de éxito** (cuando el envío ya sea real):
  - Principal: "¡Listo, {nombre}! Recibimos tu solicitud. Te contactamos en menos de 24 h hábiles `[VALIDAR CON ARMANDO]` por WhatsApp o correo." Por qué: confirma, pone un plazo y dice el canal.
  - Alt. A: "¡Gracias, {nombre}! Ya estamos revisando tu proyecto. Mientras, mira cómo trabajamos con Sunflower Garden →". Por qué: retiene al usuario en el sitio y refuerza la prueba social.
  - Alt. B: "¡Recibido! ¿Prefieres adelantar la plática? Escríbenos por WhatsApp →". Por qué: acelera el contacto con los leads más calientes.

### 2.3 `/equipo` (`app/equipo/page.tsx`)

- **Jerarquía:** H1 "Nuestro equipo" (`:29-31`), subtítulo (`:32-35`), grid de tarjetas (`:41-66`) y CTA "Cotiza tu proyecto" (`:73-83`). La estructura es correcta.
- **Problema crítico:** **todos** los integrantes muestran placeholders literales al usuario: foto "[PLACEHOLDER: foto]" (`components/PlaceholderAvatar.tsx:28`), bio "[BIO PENDIENTE…]" (`lib/data.ts:118,126,134,142,150,158`), cita "[PENDIENTE — opcional]" entre comillas y en cursiva (`app/equipo/page.tsx:54-58`, porque el string no está vacío), redes "[PENDIENTE…]" (`app/equipo/page.tsx:59-61`) y "Alejo [APELLIDO PENDIENTE]" (`lib/data.ts:116`).
- **Discrepancia:** `CLAUDE.md` dice 5 integrantes y `lib/data.ts:113-162` tiene **6** (Alejo, Alex Cipagueta, Armando Aguirre, Jackeline Cáceres, Miguel Marcano, Nicolás Dubois). `[VALIDAR CON ARMANDO]`
- **Oportunidad:** el equipo revela especialidades (Google Ads, Meta Ads, video) que el Home no vende. Esta página puede convertir mejor si cada rol se conecta con un servicio.
- **Recomendación:** no publicar `/equipo` con placeholders. O se ocultan del Nav y del Footer hasta tener fotos y bios, o se muestran solo nombre y rol, con los campos vacíos ocultos.

### 2.4 Plantilla de caso (`app/portafolio/[slug]/page.tsx`)

**Orden:** volver, industria, H1 (`headline`), descripción y etiquetas (`:64-78`), ubicación, cliente desde y "Visitar sitio real" (`:80-103`), panel de color con logo (`:108-137`), stats (`:150-158`), timeline o reto/qué hicimos/resultado (`:160-228`), servicios (`:235-251`), "Más de {cliente}" galería (`:254-271`), testimonio (`:275-292`), CTA "¿Quieres resultados como los de {cliente}?" (`:298-308`) y navegación anterior/siguiente (`:313-330`).

| Hallazgo | Ubicación | Impacto |
|---|---|---|
| La 5ª foto de la galería **siempre** es `PlaceholderPhoto`, incluso en Sunflower. Casos con menos de 3 `extraImages` muestran 2-3 placeholders visibles. | `app/portafolio/[slug]/page.tsx:269` y `:259-268` | Alto (credibilidad) |
| El "hero" del caso es un panel con el logo sobre color de marca. La primera prueba visual del trabajo hecho aparece hasta muy abajo. | `:108-137` | Medio |
| Las etiquetas de herramientas ("Ai", "Ps") están en el encabezado del caso. | `:74-78` | Bajo |
| El CTA "¿Quieres resultados como los de {cliente}?" no tiene sentido en los 6 casos que no muestran resultados. | `:298-300` | Medio |
| "Visitar sitio real ↗" saca al usuario del sitio arriba de la página, antes de la prueba y del CTA. | `:91-100` | Bajo-medio |
| No hay CTA intermedio después de la historia: el único CTA está al final. | — | Medio |
| La metadata del caso usa la `description` corta, sin keyword ni beneficio. | `:20-28` | Medio (ver Riesgos: SEO) |

**Recomendación:** que los casos sin cifras usen un CTA neutro, por ejemplo "¿Tu marca necesita algo así? → Solicita tu propuesta". La galería debe ocultar los espacios sin foto real en lugar de mostrar placeholders.

---

## 3. Prueba social: qué hay, qué falta y qué está en borrador

### 3.1 Lo que sí hay (activos reales)
- **7 clientes reales con logo** en la marquesina del Hero y en el portafolio (`lib/data.ts:164-357`). Es el activo más fuerte del sitio.
- **Sunflower Garden** con link a su sitio real (`lib/data.ts:177`), ubicación (`:175`) y año de inicio (`:176`). Pendiente confirmar que el cliente autoriza aparecer con estos datos.
- **Redes reales** de la agencia (`lib/data.ts:359-363`). Behance funciona como portafolio externo.
- Año de fundación "desde 2020" (`components/Footer.tsx:5`) `[VALIDAR CON ARMANDO]`.

### 3.2 En borrador / sin confirmar

| # | Contenido | Ubicación | Marca | Nota |
|---|---|---|---|---|
| 1 | "+150%" "crecimiento anual reportado por el cliente" | `lib/data.ts:190` | **[VALIDAR CON CLIENTE]** | Hay que confirmar la cifra, el periodo y que se puede publicar. |
| 2 | "De depender de recomendaciones, a un crecimiento del 150% cada año." / "crecimiento exponencial documentado del 150% año con año" | `lib/data.ts:220`, `:221` | **[VALIDAR CON CLIENTE]** | Contradice al #1: "reportado por el cliente" no es lo mismo que "documentado", y "cada año" no es lo mismo que "anual". Hay que elegir una sola fórmula. "Exponencial" es una afirmación fuerte. |
| 3 | "ventas promedio de $1.1–$1.2M MXN mensuales" | `lib/data.ts:221` | **[VALIDAR CON CLIENTE]** | Son **datos financieros del cliente**. Hace falta permiso explícito y por escrito para publicarlos. |
| 4 | "$20M MXN" "meta anual hacia 2026" / "~$1.65M MXN mensuales" | `lib/data.ts:191`, `:225-226` | **[VALIDAR CON CLIENTE]** | Ídem. Además, a septiembre de 2026 la "meta hacia 2026" está por vencer: conviene actualizarla o quitarla. |
| 5 | "5 años" "trabajando juntos desde 2021" | `lib/data.ts:189` | **[VALIDAR CON CLIENTE]** | El número está fijo en el código y se va a desactualizar. Mejor "Desde 2021". |
| 6 | Testimonio Sunflower (caso): "Han sido un aliado en el crecimiento de Sunflower Garden a lo largo de los años." | `lib/data.ts:229-233` | **[VALIDAR CON CLIENTE]** | No tiene autor (persona ni cargo). |
| 7 | Testimonio Sunflower (Home): "…nos han traído clientes nuevos cada semana." | `components/Testimonials.tsx:5-7` | **[VALIDAR CON CLIENTE]** | Es **distinto** del #6 aunque se atribuye al mismo cliente. Contiene una afirmación de resultado. |
| 8 | Testimonio Romero Flower Shop (Home): "…un catálogo en línea que de verdad vende…" | `components/Testimonials.tsx:10-12` | **[VALIDAR CON CLIENTE]** | Es un borrador escrito por nosotros. |
| 9 | Testimonio MiLoveUp (Home): "…El resultado superó lo que teníamos en mente." | `components/Testimonials.tsx:15-17` | **[VALIDAR CON CLIENTE]** | Es un borrador escrito por nosotros. |
| 10 | 5 estrellas en cada testimonio (Home y caso) | `components/Testimonials.tsx:45-49`, `app/portafolio/[slug]/page.tsx:280-284` | **[VALIDAR CON ARMANDO]** | Simulan una calificación que no existe. Hay que quitarlas salvo que vengan de reseñas reales (p. ej., Google). |
| 11 | Romero: "recibe pedidos también desde su sitio y sus redes… reconocible en Guadalupe, Nuevo León" | `lib/data.ts:258` | **[VALIDAR CON CLIENTE]** | Es una afirmación de resultado y de ubicación. |
| 12 | MiLoveUp: "un sitio que sus clientas describen como cercano y seguro" | `lib/data.ts:299` | **[VALIDAR CON CLIENTE]** | Es un testimonio indirecto: implica feedback de clientas que no tenemos. |
| 13 | MTS: "reforzando la percepción de exclusividad frente a sus clientes" | `lib/data.ts:281` | **[VALIDAR CON CLIENTE]** | Es un resultado no medido. |
| 14 | CliniqUp, COMEXI y Capital Ferretera: "resultado hoy" | `lib/data.ts:317`, `:335`, `:355` | **[VALIDAR CON CLIENTE]** | Son descripciones cualitativas aceptables, pero hay que confirmar que siguen vigentes y que el cliente acepta aparecer. |
| 15 | Retos de todos los casos ("dependía casi por completo de…", etc.) | `lib/data.ts:236`, `:254`, `:277`, `:295`, `:313`, `:331`, `:351` | **[VALIDAR CON CLIENTE]** | Describen la situación del cliente "antes". Un cliente puede no querer que se publique eso. |
| 16 | "Marcas reales con las que hemos construido resultados reales." | `components/Portfolio.tsx:26` | **[VALIDAR CON ARMANDO]** | Solo 1 de 7 casos muestra resultados. |

> **Hallazgo de proceso:** en el código no existe ningún marcador `// TODO(contenido): validar con cliente` (el grep sobre `web/src` no arroja resultados), aunque `CLAUDE.md` lo exige. Lo ideal es que `client-content-writer` los agregue en cada punto de esta tabla.

### 3.3 Placeholders de `/equipo` (visibles para el usuario)
- Fotos: los 6 integrantes muestran "[PLACEHOLDER: foto]" (`components/PlaceholderAvatar.tsx:27-29`).
- Bios: "[BIO PENDIENTE — 1-2 líneas…]" ×6 (`lib/data.ts:118,126,134,142,150,158`).
- Citas: "[PENDIENTE — opcional]" ×6, renderizadas entre comillas (`lib/data.ts:120…160`, `app/equipo/page.tsx:54-58`).
- Redes: "[PENDIENTE — opcional…]" ×6 (`lib/data.ts:119…159`, `app/equipo/page.tsx:59-61`).
- Apellido: "Alejo [APELLIDO PENDIENTE]" (`lib/data.ts:116`).

### 3.4 Lo que falta (y cómo conseguirlo sin inventar)
1. **Testimonios con nombre, cargo y foto** de 2-3 clientes. Lo más rápido es un formulario de 3 preguntas o una nota de voz por WhatsApp que se transcribe y el cliente aprueba por escrito.
2. **Al menos 1 dato verificable por caso**: años de relación, número de campañas, lanzamientos, seguidores, pedidos. Debe venir de reportes reales (Meta Business, Shopify, GA4) y con permiso.
3. **Reseñas de Google Business Profile** reales (pedirlas a clientes actuales; nunca redactarlas por ellos).
4. **Cifras de agencia** (número de marcas atendidas, años, ciudades) `[VALIDAR CON ARMANDO]`.
5. **Fotos reales** del equipo y de cada proyecto para eliminar los placeholders.

---

## 4. Top 10 de mejoras (ordenadas por impacto / esfuerzo)

> Prerrequisito transversal: sin medición no hay KPI. `analytics-tracking` debe instrumentar `cta_click` (con ubicación), `form_start`, `form_submit_success`/`generate_lead`, `form_error` y `whatsapp_click` antes o junto con estas mejoras (el plan de medición va en un entregable aparte).

| # | Mejora | Impacto | Esfuerzo | Quién lo implementa | KPI |
|---|---|---|---|---|---|
| 1 | **Reescribir el H1, el subtítulo y el CTA del Hero** con la propuesta de valor (copy de la sección 1). El wordmark pasa a ser visual y el tagline queda como firma. Unificar el texto del CTA en todo el sitio. | Alto | Bajo | `frontend-engineer` (copy entregado aquí) | CTR del CTA del Hero; % de rebote en Home; scroll a #portafolio |
| 2 | **Retirar o ocultar los testimonios no validados** del Home y de Sunflower, y quitar las 5 estrellas, hasta tener aprobación escrita. Reemplazarlos por los testimonios validados (con nombre y cargo) en cuanto lleguen. | Alto | Bajo | `client-content-writer` (data) + `frontend-engineer` (Testimonials.tsx) | % de prueba social validada (meta: 100 % al lanzar); riesgo reputacional = 0 |
| 3 | **Eliminar los placeholders visibles**: en `/equipo`, ocultar los campos vacíos o sacar la página del Nav hasta tener bios y fotos; en los casos, que la galería oculte los espacios sin foto (`page.tsx:269`). | Alto | Bajo | `frontend-engineer` + `client-content-writer` | Número de placeholders visibles en producción (meta: 0) |
| 4 | **Validar las cifras de Sunflower** ("+150%", ventas mensuales, meta $20M) con permiso escrito, y unificar la redacción ("reportado por el cliente" en lugar de "documentado"). Quitar la cifra de ventas si no hay permiso. "5 años" pasa a "Desde 2021". | Alto | Bajo | Armando (validar) + `client-content-writer` | Caso estrella publicado con 3 datos validados; tiempo en página del caso |
| 5 | **Reducir la fricción de `/cotizar`**: empresa y mensaje opcionales (o el mensaje guiado con una pregunta), opción "No estoy seguro / necesito asesoría", bloque "Qué pasa después" (3 pasos y tiempo de respuesta), logos de clientes junto al formulario, mensaje de éxito honesto, estado de error y lugar para la casilla del aviso de privacidad (estructura para el abogado). | Alto | Bajo | `frontend-engineer` (microcopy en la sección 2.2) | Tasa inicio→envío del formulario; % de abandono por campo |
| 6 | **Conectar el envío real del formulario** (correo interno + confirmación al prospecto, con fallback seguro en dev). **Bloqueante de lanzamiento**: hoy se pierde el 100 % de los leads. | Alto | Medio | `backend-forms` (copy de correos: siguiente entregable de marketing) | Leads recibidos / envíos (meta: 100 %); tiempo de primera respuesta |
| 7 | **Alinear el catálogo de servicios con lo que vendemos**: agregar Publicidad digital (Meta, TikTok y Google Ads), Video y Email marketing `[VALIDAR CON ARMANDO]` en `services` y `serviceOptions`; agrupar por resultado; poner un CTA por familia que preseleccione el servicio en `/cotizar`; cambiar las etiquetas de herramientas ("Ai", "Ps") por servicios. | Medio | Bajo | `frontend-engineer` (+ `client-content-writer` en las etiquetas de casos) | % de leads que eligen pauta; distribución de servicios solicitados |
| 8 | **Agregar una vía de contacto de baja fricción**: botón de WhatsApp con mensaje prellenado (Footer, CtaFinal, `/cotizar` y casos) y CTA secundario de llamada si Armando lo aprueba. | Medio | Bajo | `frontend-engineer` + `analytics-tracking` | Clics en WhatsApp; conversaciones iniciadas; leads totales (form + WA) |
| 9 | **Reescribir la metadata y el OG** con la propuesta de valor y la ciudad: title y description del Home, de `/cotizar`, de `/equipo` y por caso (hoy el caso usa la descripción corta, `page.tsx:25-28`), y un texto de OG que diga qué hacemos (hoy solo tiene el tagline, `opengraph-image.tsx:42-44`). | Medio | Bajo | `seo-specialist` (textos en el siguiente entregable) | CTR orgánico (Search Console); CTR de enlaces compartidos |
| 10 | **Reestructurar los 6 casos sin resultados**: llevarlos al formato reto→solución→resultado con al menos 1 dato verificable cada uno, mostrar el trabajo (mockups) arriba del panel de logo, agregar un CTA intermedio, usar un CTA final neutro si no hay cifras, y renombrar la sección a "Proyectos" mientras tanto. | Medio | Medio | `client-content-writer` (contenido) + `frontend-engineer` (plantilla) | Clics del caso a `/cotizar`; tiempo en página del caso |

---

## Riesgos / notas (fuera de alcance de esta auditoría)

- **`siteUrl = "https://tu-dominio.com"`** (`app/layout.tsx:22-23`): rompe las URL canónicas y de OG. Es un Pendiente humano (dominio) y lo resuelven `seo-specialist` / `infra-devops`.
- **SEO técnico** (sitemap, robots, datos estructurados `Organization`/`LocalBusiness`, canonical por página, OG por caso): no se auditó. Le toca a `seo-specialist`.
- **Accesibilidad**: los mensajes de error del formulario no están ligados con `aria-describedby`/`aria-invalid` (`QuoteForm.tsx:201-216`), y hay que revisar el contraste del azul `#0000FF` sobre `#1A1A1A` (el propio brief lo advierte, `Brief_Web_D1SRUPTIVOS.md:146`). Le toca a `accessibility-specialist`.
- **Legal / privacidad**: no hay aviso de privacidad ni banner de cookies. Ninguna táctica de captación o remarketing (Pixel, CAPI, GA4) debe activarse sin ellos. El texto lo redacta el abogado.
- **Datos financieros de clientes** (Sunflower, `lib/data.ts:221`, `:225-226`): publicarlos sin autorización escrita es un riesgo legal y comercial.
- **Correo `@gmail.com`** en el footer (`components/Footer.tsx:6`): resta credibilidad. Conviene un correo de dominio propio (Pendiente humano, va con el dominio).
- **Discrepancia del equipo** (5 en `CLAUDE.md` contra 6 en `lib/data.ts`): hay que actualizar la documentación o los datos.
- **No se revisó el sitio en vivo** ni el Figma. La auditoría se basa en el código, así que el rendimiento visual en mobile y la velocidad quedan para `performance-engineer` y `qa-engineer`.

---

## Reporte · Auditoría del sitio
Estado: ✅ Listo para revisión
Entregables (archivos):
- `marketing/01-auditoria.md`

Decisiones y por qué:
- La propuesta principal del H1 es claridad + resultado (servicios ancla + para quién + para qué) y no una cifra, porque ninguna cifra está validada todavía (regla 1).
- El wordmark pasa de H1 a elemento visual: ya está en el Nav y el H1 tiene más valor para claridad y SEO.
- Propongo "Solicita tu propuesta" sobre "Cotiza tu proyecto", porque atrae menos a quien solo compara precios. Se puede probar A/B contra "Agenda una llamada de diagnóstico".
- Recomiendo ocultar los testimonios y las estrellas hasta validarlos, en lugar de "suavizarlos": una cita redactada por nosotros sigue siendo una cita falsa (regla 2).
- En el Top 10, el envío real del formulario queda en #6 por la regla impacto/esfuerzo, pero se marca como **bloqueante de lanzamiento**.

Pendiente de validar (cliente / Armando):
- Cliente Sunflower Garden: "+150%" y su redacción, ventas $1.1–1.2M MXN/mes, meta $20M MXN, "5 años", testimonio (y autor con nombre y cargo), permiso para publicar cifras y el link.
- Clientes Romero Flower Shop y MiLoveUp: testimonios del Home (borradores) y afirmaciones de resultado en sus casos.
- Clientes MTS, CliniqUp, COMEXI y Capital Ferretera: autorización para aparecer, resultados y retos publicados.
- Armando: sede (Monterrey), año de fundación 2020, email/teléfono, rangos de presupuesto, tiempo de respuesta comprometido, si se ofrece una llamada de diagnóstico sin costo, servicios de pauta/video/email como oferta formal, número real de integrantes, estrellas en testimonios.

Handoff a dev (qué agente, qué implementar):
- `frontend-engineer`: copy del Hero y del CTA unificado (sección 1); microcopy de `/cotizar` (sección 2.2); ocultar placeholders en `/equipo` y en la galería de casos; quitar las estrellas; CTA al final de Portafolio y CTA por familia de servicio; botón de WhatsApp.
- `client-content-writer`: marcadores `TODO(contenido)` en todos los puntos de la tabla 3.2; corregir la redacción de Sunflower; cambiar las etiquetas de herramientas por servicios; reestructurar los casos sin resultados conforme lleguen los datos.
- `backend-forms`: envío real del formulario con estado de error y fallback en dev (el copy de los correos va en el siguiente entregable).
- `seo-specialist`: metadata, OG y `siteUrl` (los textos van en el siguiente entregable).
- `analytics-tracking`: eventos `cta_click`, `form_start`, `generate_lead`, `form_error`, `whatsapp_click`.

KPI que mueve:
- Tasa de conversión visita→lead (Home y casos); tasa inicio→envío del formulario; leads recibidos/envíos (hoy es 0 %); CTR del CTA del Hero; clics en WhatsApp; % de prueba social validada.
