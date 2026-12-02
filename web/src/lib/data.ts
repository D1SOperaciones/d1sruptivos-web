export type ServiceTag = "UX/UI" | "Meta" | "Ai" | "Ps" | "Figma";

export interface Service {
  title: string;
  description: string;
}

export const services: Service[] = [
  {
    title: "Diseño UX/UI",
    description: "Sitios web pensados para convertir: navegación clara, interfaces modernas y experiencia de usuario a medida.",
  },
  {
    title: "Gestión de redes sociales",
    description: "Estrategia y contenido para Meta, Instagram y Facebook que conecta con tu audiencia y genera comunidad.",
  },
  {
    title: "Branding e identidad visual",
    description: "Logotipo, paleta de colores, tipografía y papelería que le dan a tu marca una voz propia y reconocible.",
  },
  {
    title: "Diseño gráfico",
    description: "Piezas visuales para campañas, redes y punto de venta, creadas en Photoshop e Illustrator.",
  },
  {
    title: "Prototipado y diseño de producto",
    description: "Wireframes y prototipos interactivos en Figma para validar ideas antes de invertir en desarrollo.",
  },
  {
    title: "Estrategia de contenido con IA",
    description: "Planeación de contenido potenciada con inteligencia artificial para escalar tu presencia digital.",
  },
  {
    title: "Desarrollo web",
    description: "Sitios rápidos, responsivos y optimizados para buscadores, construidos con tecnología moderna.",
  },
];

export type ClientTag = "UX/UI" | "Meta" | "Ai" | "Ps" | "Figma";

export interface StatItem {
  value: string;
  label: string;
}

export interface TimelineStage {
  title: string;
  highlight: string;
  body: string;
}

export interface CaseStudyTestimonial {
  quote: string;
  author: string;
}

export interface CaseStudy {
  slug: string;
  client: string;
  industry: string;
  description: string;
  tags: ClientTag[];
  image?: string;
  /** Alt text for `image` on the case-study page (describes the photo). */
  imageAlt?: string;
  logo?: string;
  /** Icon-only mark used in the home portfolio cards (white by default, `cardInk` on hover). Falls back to `logo`. */
  cardLogo?: string;
  /** Solid brand color the home portfolio card turns into on hover. */
  cardColor?: string;
  /** Logo color on the hovered portfolio card. */
  cardInk?: string;
  /** Show the logo in its original colors (instead of `cardInk`) on the hovered portfolio card. */
  cardOriginalLogo?: boolean;
  /** Brand color used as the solid background of the case-study hero panel. */
  brandColor: string;
  /** How to recolor the logo specifically for that brand-color panel. */
  brandLogoTreatment?: "white" | "black";
  /** True when `logo` is an isotipo/icon only (no wordmark) — used to add a text lockup next to it in the marquee. */
  logoIsIsotipoOnly?: boolean;
  /** Extra real photos (mockups, product shots, etc.) shown on the case-study detail page instead of placeholders. */
  extraImages?: string[];
  /** Alt text for each entry of `extraImages`, same order. */
  extraImageAlts?: string[];
  /** Icon-only mark (no wordmark), an SVG inlined in the hero. When present, replaces the hero's full-logo panel with a grayscale corner watermark plus a blue corner glow ("isotipo degradado"). */
  isotipo?: string;
  /** City/zone shown as a small badge under the headline. */
  location?: string;
  /** Real live site of the client, linked near the CTA. */
  website?: string;
  /** 16:10 mockup of the client's live site (desktop + mobile) shown in the case-study "web capture" frame. */
  webShot?: string;
  /** Richer, free-form service chips for the detail page. Falls back to `tags`/`tagLabels` when absent. */
  detailServices?: string[];
  /** Highlighted numbers shown above the story/timeline. */
  stats?: StatItem[];
  /** When present, replaces the fixed challenge/approach/outcome blocks with a multi-stage timeline. */
  timeline?: TimelineStage[];
  /** Optional testimonial shown on the detail page, before the closing CTA. */
  testimonial?: CaseStudyTestimonial;
  headline: string;
  challenge: string;
  approach: string;
  outcome: string;
}

export const tagLabels: Record<ClientTag, string> = {
  "UX/UI": "Diseño UX/UI",
  Meta: "Gestión de redes sociales (Meta)",
  Ai: "Estrategia de contenido con IA",
  Ps: "Diseño gráfico (Photoshop)",
  Figma: "Prototipado en Figma",
};

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  photo?: string;
  quote?: string;
}

// Orden alfabético por nombre — confirmado. No reordenar sin nueva confirmación.
export const team: TeamMember[] = [
  {
    id: "alejo",
    name: "Alejo [APELLIDO PENDIENTE]",
    role: "Google Ads",
    quote: "Si te buscan, que te encuentren a ti primero.", // TODO(contenido): frase inventada, validar con el integrante
  },
  {
    id: "alex-cipagueta",
    name: "Alex Cipagueta",
    role: "Editor de video",
    quote: "Donde otros ven clips sueltos, yo veo una historia.", // TODO(contenido): frase inventada, validar con el integrante
  },
  {
    id: "armando-aguirre",
    name: "Armando Aguirre",
    role: "CEO",
    quote: "Una marca con rumbo no necesita suerte, necesita estrategia.", // TODO(contenido): frase inventada, validar con el integrante
  },
  {
    id: "jackeline-caceres",
    name: "Jackeline Cáceres",
    role: "Project Manager",
    quote: "Cero caos, todo en orden y cada entrega a tiempo.", // TODO(contenido): frase inventada, validar con el integrante
  },
  {
    id: "miguel-marcano",
    name: "Miguel Marcano",
    role: "Editor de video",
    quote: "Los primeros tres segundos lo deciden todo.", // TODO(contenido): frase inventada, validar con el integrante
  },
  {
    id: "nicolas-dubois",
    name: "Nicolás Dubois",
    role: "Marketing / Meta Ads (media buyer)",
    quote: "Cada peso invertido debe volver con compañía.", // TODO(contenido): frase inventada, validar con el integrante
  },
];

export const caseStudies: CaseStudy[] = [
  {
    slug: "sunflower-garden",
    client: "Sunflower Garden",
    industry: "Floristería",
    description:
      "Rediseño de identidad, sitio web, campañas publicitarias y manejo de redes sociales.",
    tags: ["UX/UI", "Meta", "Ai"],
    image: "/clients/sunflower-garden/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Ramo de rosas rojas y rosadas de Sunflower Garden con un oso de peluche y una tarjeta de San Valentín",
    logo: "/clients/sunflower-garden/logo-full.svg",
    isotipo: "/clients/sunflower-garden/isotipo.svg",
    cardLogo: "/clients/sunflower-garden/isotipo.svg",
    cardColor: "#783348",
    cardInk: "#FFFFEE",
    brandColor: "#FFFFEE",
    location: "Guadalajara, Jalisco — ZMG",
    website: "https://sunflowergarden.mx/",
    webShot: "/clients/sunflower-garden/web-mockup.webp",
    detailServices: [
      "Branding",
      "Website e-commerce",
      "Meta Ads",
      "TikTok Ads",
      "Estrategia de contenido (Threads)",
      "Email marketing",
      "Estrategia comercial y escalabilidad",
      "Campañas estacionales",
    ],
    stats: [
      { value: "5 años", label: "de colaboración, a partir de 2021" },
      { value: "+150%", label: "crecimiento anual reportado por el cliente" },
      { value: "$20M MXN", label: "meta anual hacia 2026" },
    ],
    timeline: [
      {
        title: "Antes de D1SRUPTIVOS (2021)",
        highlight:
          "Una marca sin rostro digital, sostenida solo por el boca a boca.",
        body: "Antes de trabajar con nosotros, Sunflower Garden dependía casi por completo de recomendaciones. Su identidad de marca era genérica, sin una presencia sólida en redes ni un sitio propio: vendían flores de calidad, pero el mundo digital no lo sabía todavía.",
      },
      {
        title: "El reto",
        highlight:
          "Convertir la buena reputación local en un motor de ventas constante.",
        body: "El reto no era solo “estar en internet” — era construir, desde cero, un sistema comercial completo: marca, sitio de e-commerce, y una máquina de adquisición de clientes que no dependiera únicamente de la suerte del boca a boca.",
      },
      {
        title: "La estrategia (qué hicimos)",
        highlight:
          "Construimos la infraestructura digital completa: Facebook, Google, website y más.",
        body: "Empezamos por el branding — dándole a Sunflower Garden una identidad de marca real y consistente — y su website de e-commerce. A partir de ahí, montamos su infraestructura de adquisición: Meta Ads, TikTok Ads, estrategia de contenido en Threads y email marketing, todo trabajando en conjunto.",
      },
      {
        title: "La ejecución",
        highlight: "Cada fecha comercial, una campaña distinta — y una prueba nueva.",
        body: "Trabajamos campaña tras campaña en las fechas clave del año — San Valentín, Primavera, Día de las Madres — probando creatividades, contenido generado por usuarios (UGC) y optimizando constantemente. Con el tiempo, nuestra participación creció hacia estrategia comercial y de escalabilidad, no solo publicidad.",
      },
      {
        title: "El resultado hoy",
        highlight:
          "De depender de recomendaciones, a un crecimiento del 150% cada año.",
        body: "Hoy Sunflower Garden mantiene ventas promedio de $1.1–$1.2M MXN mensuales, con un crecimiento exponencial documentado del 150% año con año. Ya no dependen de la suerte: tienen un sistema.",
      },
      {
        title: "Hacia dónde van",
        highlight: "La meta: $20M MXN al año.",
        body: "De cara a 2026, Sunflower Garden tiene una meta de aproximadamente $20M MXN anuales (~$1.65M MXN mensuales) — una meta que se apoya en la base que construimos juntos.",
      },
    ],
    testimonial: {
      quote:
        "Fueron un aliado en el crecimiento de Sunflower Garden a lo largo de los años.",
      author: "Sunflower Garden",
    },
    headline: "Una nueva vida digital para Sunflower Garden",
    challenge:
      "Sunflower Garden ya tenía un catálogo hermoso de arreglos florales, pero su presencia digital no reflejaba esa calidez: sin sitio web propio y con redes sociales que no comunicaban su estilo. Necesitaban un espacio en línea que se sintiera tan cuidado como cada uno de sus ramos.",
    approach:
      "Empezamos por una identidad de marca renovada, seguida de un sitio web pensado para que comprar flores en línea fuera tan sencillo como pedirlas en tienda. En paralelo, tomamos el control de sus redes sociales y lanzamos campañas publicitarias segmentadas para fechas clave como San Valentín y Día de las Madres.",
    outcome:
      "Hoy Sunflower Garden tiene una identidad consistente en cada punto de contacto digital, un flujo constante de pedidos a través de redes y una comunidad que reconoce su estilo a primera vista.",
  },
  {
    slug: "cliniqup",
    client: "CliniqUp",
    industry: "Marketing médico",
    description:
      "Branding desde cero, manejo de redes sociales y landing page para atraer pacientes y médicos.",
    tags: ["Ps", "Figma"],
    image: "/clients/cliniqup/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Profesional de la salud con uniforme quirúrgico negro y estetoscopio al cuello",
    logo: "/clients/cliniqup/logo.svg",
    isotipo: "/clients/cliniqup/isotipo.svg",
    cardColor: "#103C34",
    cardOriginalLogo: true,
    brandColor: "#103C34",
    headline: "Construyendo CliniqUp desde cero",
    challenge:
      "CliniqUp nació como un concepto de marketing médico sin marca ni presencia digital. El reto era construir una identidad confiable, capaz de conectar tanto con médicos como con pacientes.",
    approach:
      "Desarrollamos su branding desde cero, tomamos el manejo de sus redes sociales y diseñamos una landing page pensada para atraer tanto a médicos interesados en el servicio como a pacientes que buscan atención de calidad.",
    outcome:
      "Hoy CliniqUp tiene una marca sólida y una presencia digital lista para seguir creciendo dentro del sector salud.",
  },
  {
    slug: "romero-flower",
    client: "Romero Flower Shop",
    industry: "Floristería / e-commerce",
    description:
      "Sitio web, catálogos de producto, campañas publicitarias y gestión de redes.",
    tags: ["UX/UI", "Meta", "Ai"],
    image: "/clients/romero-flower/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Mujer sonriente sosteniendo un ramo de lilis y flores amarillas de Romero Flower Shop",
    logo: "/clients/romero-flower/logo-full.png",
    isotipo: "/clients/romero-flower/isotipo.svg",
    cardLogo: "/clients/romero-flower/isotipo.svg",
    cardColor: "#64262C",
    cardInk: "#E6D6CF",
    brandColor: "#64262C",
    location: "Monterrey, Nuevo León",
    website: "https://romeroflowershop.com/",
    webShot: "/clients/romero-flower/web-mockup-v2.webp",
    stats: [
      {
        value: "$30k → $700k MXN",
        label: "facturación en fechas fuertes (punto de arranque vs. temporada alta)",
      },
      { value: "900 → 20k", label: "seguidores en redes sociales" },
      { value: "4.6★", label: "calificación en Google, con 62 reseñas" },
    ],
    timeline: [
      {
        title: "Antes de D1SRUPTIVOS (2024)",
        highlight: "Un negocio de temporadas, sostenido solo por referidos.",
        body: "Romero Flower Shop es una florería de Monterrey con tienda en línea en Shopify y pedidos también por WhatsApp. Antes de trabajar con nosotros, sus ventas dependían casi por completo de recomendaciones de boca en boca y se concentraban en fechas como San Valentín, Día Amarillo y Día de la Madre, sin un sistema que generara ventas predecibles el resto del año.",
      },
      {
        title: "El reto",
        highlight: "Pasar de ventas por temporada a un crecimiento sostenido.",
        body: "El reto era construir una presencia digital que no dependiera únicamente de la suerte de cada fecha comercial, empezando por algo tan concreto como anuncios que llegaran a las personas correctas en el momento correcto.",
      },
      {
        title: "La estrategia (qué hicimos)",
        highlight: "Empezamos con Meta Ads y fuimos escalando a website y branding.",
        body: "Iniciamos un mes antes del Día de las Madres de 2024, trabajando exclusivamente sus anuncios en Meta. Conforme los resultados se consolidaron, fuimos escalando hacia su sitio web — hoy su tienda en línea en Shopify (romeroflowershop.com) — y hacia su identidad de marca.",
      },
      {
        title: "El resultado hoy",
        highlight: "De facturar $30 mil a $700 mil MXN en fechas fuertes.",
        body: "Hoy Romero Flower Shop factura hasta $700 mil MXN en sus fechas comerciales más fuertes, partiendo de un punto de arranque de $30 mil MXN. Su comunidad en redes creció de 900 a 20 mil seguidores, y mantiene una calificación de 4.6 estrellas en Google con 62 reseñas, con un catálogo que va de los $290 a los $9,999 pesos y un ticket típico de $1,500 a $4,500 MXN.",
      },
    ],
    headline: "De los referidos a una marca que vende todo el año: Romero Flower Shop",
    challenge:
      "Romero Flower Shop es una florería de Monterrey con tienda en línea en Shopify y pedidos por WhatsApp, con fechas fuertes como San Valentín, Día Amarillo y Día de la Madre. Antes de trabajar con nosotros, sus ventas dependían casi por completo de referidos y de esas temporadas, sin un sistema que generara ventas predecibles el resto del año.",
    approach:
      "Empezamos un mes antes del Día de las Madres de 2024 trabajando únicamente sus anuncios en Meta. Conforme los resultados se consolidaron, fuimos escalando el trabajo hacia su sitio web y su identidad de marca, construyendo una presencia digital completa alrededor de su catálogo y sus fechas comerciales clave.",
    outcome:
      "Hoy Romero Flower Shop factura hasta $700 mil MXN en sus fechas más fuertes, partiendo de un punto de arranque de $30 mil MXN, con una comunidad que creció de 900 a 20 mil seguidores y una calificación de 4.6 estrellas en Google con 62 reseñas.",
  },
  {
    slug: "mts-luxury-travels",
    client: "MTS Luxury Travels",
    industry: "Viajes de lujo",
    description:
      "Rebranding completo: logotipo, paleta de colores y tipografía con estilo elegante y profesional.",
    tags: ["Ps", "Figma"],
    image: "/clients/mts-luxury-travels/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Pueblo costero iluminado sobre un acantilado junto al mar al atardecer",
    logo: "/clients/mts-luxury-travels/logo.png",
    isotipo: "/clients/mts-luxury-travels/isotipo.svg",
    cardColor: "#001A31",
    cardOriginalLogo: true,
    brandColor: "#001A31",
    logoIsIsotipoOnly: true,
    extraImages: [
      "/clients/mts-luxury-travels/mockup-tarjetas.webp",
      "/clients/mts-luxury-travels/mockup-shirt.webp",
    ],
    extraImageAlts: [
      "Tarjetas de presentación de MTS Luxury Travels con la nueva identidad en azul marino y dorado",
      "Playera polo azul marino con el monograma de MTS Luxury Travels en dorado",
    ],
    headline: "Una marca a la altura de MTS Luxury Travels",
    challenge:
      "MTS Luxury Travels ofrecía experiencias de viaje de alto nivel, pero su identidad visual no comunicaba esa exclusividad. Necesitaban una marca que hablara el mismo idioma que sus clientes.",
    approach:
      "Desarrollamos un rebranding completo: un nuevo logotipo, paleta de colores y tipografía pensados para transmitir elegancia y confianza, aplicados de forma consistente en cada material de la marca.",
    outcome:
      "Hoy MTS Luxury Travels cuenta con una identidad visual que respalda cada propuesta de viaje que ofrecen, reforzando la percepción de exclusividad frente a sus clientes.",
  },
  {
    slug: "miloveup",
    client: "MiLoveUp",
    industry: "E-commerce",
    description:
      "Diseño y desarrollo de sitio web enfocado en transmitir confianza y modernidad.",
    tags: ["UX/UI", "Ps"],
    image: "/clients/miloveup/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Producto rosa de MiLoveUp en una sesión fotográfica de catálogo",
    logo: "/clients/miloveup/logo-full.svg",
    isotipo: "/clients/miloveup/isotipo.svg",
    cardLogo: "/clients/miloveup/isotipo.png",
    cardColor: "#10CFC9",
    cardInk: "#FFFFFF",
    brandColor: "#FFFFFF",
    headline: "Confianza y diseño para MiLoveUp",
    challenge:
      "Como marca de productos íntimos para mujeres, MiLoveUp necesitaba un sitio web que transmitiera confianza y discreción sin sacrificar un diseño moderno y atractivo.",
    approach:
      "Diseñamos y desarrollamos una plataforma de e-commerce enfocada en la experiencia de compra: navegación clara, fichas de producto cuidadas y un lenguaje visual que equilibra sensibilidad y modernidad.",
    outcome:
      "El resultado es un sitio que sus clientas describen como cercano y seguro, alineado con la propuesta de valor de la marca.",
  },
  {
    slug: "comexi",
    client: "COMEXI",
    industry: "Maquinaria para empaque flexible",
    description:
      "Identidad de marca para el mercado mexicano y comunicación B2B en redes sociales: contenido de comunidad, eventos, expos y alianzas estratégicas.",
    tags: ["Ps", "Ai", "Meta"],
    image: "/clients/comexi/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Almacén con cajas de madera apiladas y un operador en un montacargas",
    logo: "/clients/comexi/logo-color.svg",
    isotipo: "/clients/comexi/isotipo.svg",
    cardColor: "#303030",
    cardOriginalLogo: true,
    brandColor: "#303030",
    location: "Monterrey, Nuevo León — COMEXI Latinoamericana",
    website: "https://comexi.com/",
    detailServices: [
      "Identidad de marca en México",
      "Dirección de arte para identidad de marca",
      "Contenido para Facebook y LinkedIn",
      "Copywriting B2B industrial",
      "Gestión de comunidad y engagement",
      "Comunicación de eventos, expos y alianzas",
    ],
    headline: "La voz de COMEXI en México, de la marca a la comunidad",
    challenge:
      "COMEXI es una empresa industrial fundada en 1954 en Girona, España, especializada en el diseño, fabricación y distribución de maquinaria y soluciones para la industria del envase flexible: impresión flexográfica, offset y digital, laminación y recubrimiento, corte y láser, automatización y manipulación de bobinas, además de servicio técnico, formación y soluciones digitales como Comexi Cloud. Su mercado es completamente B2B — fabricantes y convertidores de empaque flexible e impresores industriales — y su comunicación digital necesitaba reflejar ese posicionamiento tecnológico en México.",
    approach:
      "Desde mediados de 2025 acompañamos a COMEXI Latinoamericana en dos frentes. Primero, desarrollamos su identidad de marca para el mercado mexicano: una línea visual y un tono de comunicación propios para México, alineados con su identidad corporativa global. Después, construimos su estrategia de contenido en redes sociales: publicaciones pensadas para mantener a su comunidad activa e involucrada, piezas sobre su maquinaria y soluciones —como F1 Evolution y ML2— y la comunicación oportuna de su participación en eventos y expos de la industria y de sus nuevas colaboraciones estratégicas. En cada pieza cuidamos no exponer información sensible de sus clientes en las fotografías industriales.",
    outcome:
      "Hoy COMEXI Latinoamericana tiene una marca coherente en México y una presencia constante en redes sociales: una comunidad que interactúa con su contenido y que se entera, en tiempo real, de sus participaciones en eventos y expos y de sus nuevas alianzas. Todo ello refuerza su posicionamiento como referente tecnológico entre fabricantes y convertidores de empaque flexible del país.",
  },
  {
    slug: "capital-ferretera",
    client: "Capital Ferretera",
    industry: "Ferretería",
    description:
      "Desarrollo de página web, contenido para redes sociales y producción fotográfica de producto.",
    tags: ["UX/UI", "Ps"],
    image: "/clients/capital-ferretera/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Exhibidor de la tienda con pinzas, desarmadores, flexómetros y chalecos de seguridad",
    logo: "/clients/capital-ferretera/logo-full.svg",
    isotipo: "/clients/capital-ferretera/isotipo.svg",
    cardLogo: "/clients/capital-ferretera/isotipo.svg",
    cardColor: "#2D3245",
    cardOriginalLogo: true,
    brandColor: "#2D3245",
    brandLogoTreatment: "white",
    headline: "Capital Ferretera, ahora también en línea",
    challenge:
      "Capital Ferretera era conocida en su zona por su variedad de producto, pero no tenía presencia digital que respaldara esa reputación ni contenido que mostrara su catálogo.",
    approach:
      "Desarrollamos su página web, nos encargamos de la producción fotográfica de producto y creamos contenido constante para redes sociales, mostrando su variedad de herramientas y materiales.",
    outcome:
      "Hoy Capital Ferretera tiene un catálogo visual a la altura de su inventario físico y una presencia digital que refuerza la confianza de sus clientes.",
  },
];

export const socialLinks = {
  instagram: "https://www.instagram.com/d1sruptivos",
  facebook: "https://www.facebook.com/share/1EjKLYHqsV/?mibextid=wwXIfr",
  behance: "https://www.behance.net/d1sruptivos",
};

export const serviceOptions = [
  "Diseño UX/UI",
  "Gestión de redes sociales",
  "Branding e identidad visual",
  "Diseño gráfico",
  "Prototipado y diseño de producto",
  "Estrategia de contenido con IA",
  "Desarrollo web",
];

/** Budget ranges offered in the /cotizar form (optional field). */
export const budgetRanges = [
  "Menos de $15,000 MXN",
  "$15,000 - $35,000 MXN",
  "$35,000 - $75,000 MXN",
  "Más de $75,000 MXN",
  "Prefiero platicarlo primero",
];
