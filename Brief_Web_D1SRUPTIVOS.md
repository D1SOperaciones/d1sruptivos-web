# Brief de proyecto — Sitio web D1SRUPTIVOS

> Copia y pega este documento completo como primer prompt en Claude Code. Incluye todo el contexto que necesita para trabajar sin ida y vuelta.

---

## 1. Contexto del proyecto

Quiero que construyas el sitio web de **D1SRUPTIVOS**, una agencia de marketing digital y branding. Este es el sitio de la propia agencia (no de un cliente), así que debe funcionar como un portafolio + landing page que genere contacto/leads.

**Frase de posicionamiento (tagline):** "Te impulsamos al éxito"

**Frase ancla / cita destacada:**
> "El éxito no ocurre por casualidad, se construye con estrategia, creatividad y pasión"

**Descripción de la marca (usar como base para el copy del Hero/About):**
En D1SRUPTIVOS creemos que las marcas con visión necesitan estrategias disruptivas para destacar en un mercado competitivo. Nuestra meta es simple: impulsar el negocio de nuestros clientes al éxito con soluciones creativas, medibles y hechas a su medida.

**Redes sociales a enlazar (URLs reales, usar estas, no placeholders):**
- Instagram: https://www.instagram.com/d1sruptivos
- Facebook: https://www.facebook.com/share/1EjKLYHqsV/?mibextid=wwXIfr
- Behance: https://www.behance.net/d1sruptivos

**Logo:** ya tengo los archivos finales del logo (isotipo del cerebro low-poly en blanco + wordmark "D1SRUPTIVOS"), en PNG con fondo transparente y también en SVG (versión blanca y versión "og" para redes/meta tags). Se los voy a adjuntar directo en el proyecto — pídeme que te los pase a la carpeta de assets (`/public` o `/assets`) en lugar de generar un logo nuevo o usar placeholder.

---

## 2. Diseño ya definido (no inventar, seguir esto al pie de la letra)

Ya tengo un diseño en Figma que debes seguir como fuente de verdad visual (layout, espaciados, jerarquía, componentes):

🔗 **Figma:** https://www.figma.com/design/Bn16YQo6pNW8EEa2LICDYJ/Web-page---D1S?node-id=0-1&t=Vqj5FaOBS30bPJpg-1

> **Importante — cómo usar esta referencia:** NO quiero que copies el Figma tal cual, literal componente por componente. Ese diseño no es funcional y lo estoy usando solo como **guía de dirección de arte**: tómalo como inspiración del estilo minimalista y futurístico (paleta oscura, acentos en azul eléctrico, tipografía geométrica en mayúsculas, degradados sutiles, tarjetas de proyecto tipo mockup de celular). A partir de ahí, tienes libertad creativa para proponer tu propia composición de layout, espaciados, micro-interacciones y jerarquía visual — siempre y cuando se sienta parte de la misma familia visual. Si tienes buenas ideas para mejorar la experiencia respecto al Figma original, adelante, propónmelas.
> Si necesitas ver alguna sección puntual del Figma para inspirarte, pídeme capturas de pantalla.

### Paleta de colores (usar exactamente estos hex, definir como variables CSS/Tailwind config)

| Uso | Color | Hex |
|---|---|---|
| Color principal / acentos, botones, links, highlights | Azul | `#0000FF` |
| Fondo secundario / secciones oscuras | Negro grisáceo | `#1A1A1A` |
| Fondo principal | Gris claro | `#D9D9D9` |
| Texto sobre fondo oscuro | Blanco | `#FFFFFF` |

Del portafolio se nota además un uso de **degradados sutiles de azul/morado sobre fondo oscuro** en las secciones de cierre — replicar ese efecto donde el Figma lo indique.

### Estilo visual observado

- Logo: un cerebro geométrico low-poly en blanco/línea, junto al wordmark "D1SRUPTIVOS" (con el "1" en vez de "I").
- Tipografía de titulares: sans-serif condensada/geométrica en mayúsculas (similar a la del logo).
- Tono visual: oscuro, tech, moderno, minimalista, con toques de azul eléctrico como color de energía/acento.
- Tarjetas de "case studies" con: nombre del cliente, tags de servicios/herramientas usadas (badges azules tipo pill: UX/UI, Meta, Ai, Ps, Figma), logo del cliente, mockups de celular con capturas de Instagram/sitio web, y un párrafo descriptivo corto.

---

## 3. Estructura de páginas / secciones

1. **Hero**
   - Logo + nombre "D1SRUPTIVOS"
   - Tagline: "Te impulsamos al éxito"
   - CTA principal: "Agenda una llamada" / "Cotiza tu proyecto" (botón azul `#0000FF`)

2. **Sobre nosotros**
   - Texto de la sección 1 (descripción de marca de arriba)
   - Opcional: 3-4 valores o pilares (estrategia, creatividad, resultados medibles, soluciones a medida)

3. **Servicios**
   Basado en las etiquetas que aparecen repetidas en los casos de éxito, los servicios son:
   - Diseño UX/UI (sitios web)
   - Gestión de redes sociales (Meta / Instagram / Facebook)
   - Branding e identidad visual (logotipo, paleta, tipografía, papelería)
   - Diseño gráfico (Photoshop / Illustrator)
   - Prototipado y diseño de producto (Figma)
   - Estrategia de contenido / marketing con IA
   - Desarrollo web

4. **Portafolio / Casos de éxito** (grid o carrusel de tarjetas, replicar formato del Figma)
   Incluir estos clientes reales, con su descripción resumida:

   | Cliente | Rubro | Qué se hizo |
   |---|---|---|
   | **Sunflower Garden** | Floristería | Rediseño de identidad, sitio web, campañas publicitarias y manejo de redes sociales. |
   | **Romero Flower** | Floristería / e-commerce | Sitio web, catálogos de producto, campañas publicitarias y gestión de redes. |
   | **MTS Luxury Travels** | Viajes de lujo | Rebranding completo: logotipo, paleta de colores y tipografía con estilo elegante y profesional. |
   | **MiLoveUp** | E-commerce (productos íntimos) | Diseño y desarrollo de sitio web enfocado en transmitir confianza y modernidad. |
   | **CliniqUp** | Marketing médico (SaaS/agencia) | Branding desde cero, manejo de redes sociales y landing page para atraer pacientes/médicos. |
   | **COMEXI** | Empaques flexibles (industrial, global) | Estrategia de contenido y materiales digitales para posicionamiento internacional. |
   | **Capital Ferretera** | Ferretería | Desarrollo de página web, contenido para redes sociales y producción fotográfica de producto. |

   Cada tarjeta debe mostrar: logo del cliente, nombre, tags de servicios (badges), descripción corta (2-3 líneas) y mockups (usar imágenes placeholder por ahora, yo las reemplazo después).

5. **Testimonios** (opcional, dejar sección lista con placeholders si no tengo testimonios reales todavía)

6. **Cierre / CTA final**
   - Repetir la cita: "El éxito no ocurre por casualidad, se construye con estrategia, creatividad y pasión"
   - Texto: "En D1SRUPTIVOS estamos listos para ser tu aliado digital y llevar tu marca al siguiente nivel."
   - Botón de contacto

7. **Footer**
   - Logo
   - Iconos de redes con link real: [Instagram](https://www.instagram.com/d1sruptivos), [Facebook](https://www.facebook.com/share/1EjKLYHqsV/?mibextid=wwXIfr), [Behance](https://www.behance.net/d1sruptivos) — deben abrir en pestaña nueva (`target="_blank" rel="noopener noreferrer"`).
   - Botón/link "Comenzar proyecto" → ver punto 8, no debe ser un `mailto:` ni un ancla, debe navegar a una página interna real.
   - Datos de contacto (dejar placeholders: email, teléfono, ubicación)
   - Copyright

---

## 4. Navegación y funcionalidad de contacto (importante)

El sitio es multi-página (o multi-ruta si usas Next.js/React Router), no solo un landing de una sola vista. Todos los CTAs de contacto deben llevar a **páginas propias dentro del mismo dominio**, no a anchors de la misma página ni a WhatsApp/mailto directo:

- **"Comenzar proyecto"** (footer y CTAs del Hero/cierre) → redirige a una ruta propia, ej. `/cotizar` o `/contacto`.
- Esa página debe incluir un **formulario de cotización** con, al menos:
  - Nombre completo
  - Empresa / marca
  - Email
  - Teléfono / WhatsApp
  - Selección de servicio(s) de interés (checkboxes o multi-select, usando la lista de servicios de la sección 3: UX/UI, redes sociales, branding, diseño gráfico, prototipado, estrategia/contenido con IA, desarrollo web)
  - Presupuesto estimado (rango, opcional)
  - Mensaje / cuéntanos sobre tu proyecto (textarea)
  - Botón de envío
- Por ahora el formulario puede simular el envío (mostrar estado de "enviado con éxito") ya que no tengo backend/servicio de email definido todavía — pregúntame si quiero conectarlo a algo como Formspree, Resend, un backend propio, etc. antes de dejarlo solo como maqueta.
- Validaciones básicas de formulario (campos requeridos, formato de email).
- Cada tarjeta de "Casos de éxito" en el portafolio, si en algún momento tiene un link "Ver más", también debe llevar a su propia ruta de detalle (ej. `/portafolio/sunflower-garden`) en vez de un modal genérico — solo si decides expandir el portafolio a páginas de detalle; si no, está bien mantenerlo como tarjetas simples sin ruta propia por ahora.

---

## 5. Contenido pendiente que debes pedirme (no inventar datos de contacto reales)

- Fotos/mockups reales de cada cliente (por ahora usar placeholders con proporciones correctas de mockup de celular).
- Datos de contacto reales (email, teléfono, WhatsApp, dirección si aplica).
- Dominio real del sitio (para configurar meta tags, sitemap, Open Graph con el `Cerebro-og.svg`/PNG que ya tengo).
- A qué servicio se conectará el formulario de cotización (Formspree, backend propio, correo directo, CRM, etc.).
- Tipografía exacta si la tienes definida en Figma (nombre de la fuente); si no, sugiere una alternativa gratuita en Google Fonts que se vea similar a la del logo (condensada, geométrica, mayúsculas).

---

## 6. Requerimientos técnicos

- Sitio 100% responsive (mobile-first), ya que el portafolio se consume mucho desde celular.
- Stack sugerido: **[definir aquí: React + Tailwind / Next.js / HTML-CSS-JS puro]** — *(elige el que prefieras o dile a Claude Code cuál usar; si no tienes preferencia, Next.js + Tailwind es una buena opción por SEO y velocidad)*.
- Animaciones sutiles al hacer scroll (fade-in / slide-up) para las tarjetas de portafolio, sin exagerar — mantener el tono profesional.
- Optimizar imágenes y tiempos de carga.
- SEO básico: meta título, meta descripción, favicon con el logo, Open Graph para compartir en redes.
- Accesibilidad básica: contraste adecuado (cuidado con el azul `#0000FF` sobre negro, verificar contraste con texto blanco/gris).

---

## 7. Cómo quiero que trabajes (instrucciones para Claude Code)

1. Antes de escribir código, resume en tus propias palabras la estructura del sitio y tu propuesta de dirección de arte (basada en el Figma, no copiada), y pregúntame si necesitas capturas de pantalla del Figma para alguna sección específica.
2. Construye primero el esqueleto (Hero, About, Servicios, Portafolio, CTA, Footer) con contenido real de este brief y estilos base (colores, tipografía), incluyendo la ruta `/cotizar` con el formulario funcional (aunque sea simulado).
3. Usa placeholders claramente marcados (`[PLACEHOLDER: foto real cliente]`) solo para lo que de verdad no tengas — el logo y las redes sociales ya son reales, no placeholders.
4. Después de tener el esqueleto, iteramos sección por sección comparando contra el Figma como referencia de estilo, no como calco exacto.
5. Pregúntame por el stack técnico si no lo definí arriba, antes de instalar dependencias.
6. Pregúntame por el servicio de envío del formulario antes de dejarlo como maqueta permanente.

---

**Colores para copiar directo a variables:**
```css
--color-primary: #0000FF;
--color-bg-dark: #1A1A1A;
--color-bg-light: #D9D9D9;
```
