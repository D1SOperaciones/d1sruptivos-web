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
  logoForceWhite?: boolean;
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
  /** City/zone shown as a small badge under the headline. */
  location?: string;
  /** Year the client started working with the agency. */
  clientSince?: number;
  /** Real live site of the client, linked near the CTA. */
  website?: string;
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
  bio: string;
  photo?: string;
  social?: string;
  quote?: string;
}

// Orden alfabético por nombre — confirmado. No reordenar sin nueva confirmación.
export const team: TeamMember[] = [
  {
    id: "alejo",
    name: "Alejo [APELLIDO PENDIENTE]",
    role: "Google Ads",
    bio: '[BIO PENDIENTE — 1-2 líneas, tono con personalidad, acorde a "Te impulsamos al éxito"]',
    social: "[PENDIENTE — opcional, puede quedar vacío si no aplica]",
    quote: "[PENDIENTE — opcional]",
  },
  {
    id: "alex-cipagueta",
    name: "Alex Cipagueta",
    role: "Editor de video",
    bio: '[BIO PENDIENTE — 1-2 líneas, tono con personalidad, acorde a "Te impulsamos al éxito"]',
    social: "[PENDIENTE — opcional, puede quedar vacío si no aplica]",
    quote: "[PENDIENTE — opcional]",
  },
  {
    id: "armando-aguirre",
    name: "Armando Aguirre",
    role: "CEO",
    bio: '[BIO PENDIENTE — 1-2 líneas, tono con personalidad, acorde a "Te impulsamos al éxito"]',
    social: "[PENDIENTE — opcional, puede quedar vacío si no aplica]",
    quote: "[PENDIENTE — opcional]",
  },
  {
    id: "jackeline-caceres",
    name: "Jackeline Cáceres",
    role: "Project Manager",
    bio: '[BIO PENDIENTE — 1-2 líneas, tono con personalidad, acorde a "Te impulsamos al éxito"]',
    social: "[PENDIENTE — opcional, puede quedar vacío si no aplica]",
    quote: "[PENDIENTE — opcional]",
  },
  {
    id: "miguel-marcano",
    name: "Miguel Marcano",
    role: "Editor de video",
    bio: '[BIO PENDIENTE — 1-2 líneas, tono con personalidad, acorde a "Te impulsamos al éxito"]',
    social: "[PENDIENTE — opcional, puede quedar vacío si no aplica]",
    quote: "[PENDIENTE — opcional]",
  },
  {
    id: "nicolas-dubois",
    name: "Nicolás Dubois",
    role: "Marketing / Meta Ads (media buyer)",
    bio: '[BIO PENDIENTE — 1-2 líneas, tono con personalidad, acorde a "Te impulsamos al éxito"]',
    social: "[PENDIENTE — opcional, puede quedar vacío si no aplica]",
    quote: "[PENDIENTE — opcional]",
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
    brandColor: "#FFFFEE",
    location: "Guadalajara, Jalisco — ZMG",
    clientSince: 2021,
    website: "https://sunflowergarden.mx/",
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
      { value: "5 años", label: "trabajando juntos desde 2021" },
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
        body: "De cara a 2026, Sunflower Garden tiene una meta de aproximadamente $20M MXN anuales (~$1.65M MXN mensuales) — y seguimos siendo parte de ese camino.",
      },
    ],
    testimonial: {
      quote:
        "Han sido un aliado en el crecimiento de Sunflower Garden a lo largo de los años.",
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
    brandColor: "#64262C",
    headline: "Del mostrador a la pantalla: Romero Flower Shop",
    challenge:
      "Romero Flower Shop dependía casi por completo de clientes de paso y recomendaciones de boca en boca. Sin catálogo digital ni redes activas, perdían pedidos frente a floristerías que ya vendían en línea.",
    approach:
      "Construimos un sitio web con catálogo de producto navegable, organizamos su contenido para redes sociales y lanzamos campañas publicitarias enfocadas en fechas de alta demanda. También ordenamos su gestión de redes para mantener una comunicación constante con sus seguidores.",
    outcome:
      "Ahora Romero Flower Shop recibe pedidos también desde su sitio y sus redes, con una imagen de marca reconocible en Guadalupe, Nuevo León y alrededores.",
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
    slug: "comexi",
    client: "COMEXI",
    industry: "Empaques flexibles",
    description:
      "Estrategia de contenido y materiales digitales para posicionamiento internacional.",
    tags: ["Ps", "Ai"],
    image: "/clients/comexi/photo.jpg",
    // TODO(contenido): validar alt con cliente (descripción visual de la foto).
    imageAlt: "Almacén con cajas de madera apiladas y un operador en un montacargas",
    logo: "/clients/comexi/logo-color.svg",
    brandColor: "#303030",
    headline: "Contenido con alcance global para COMEXI",
    challenge:
      "COMEXI es una empresa consolidada en soluciones de empaques flexibles, pero su comunicación digital no reflejaba su posicionamiento como jugador internacional.",
    approach:
      "Diseñamos una estrategia de contenido y materiales digitales orientados a públicos industriales globales, cuidando que cada pieza reforzara su experiencia y presencia en el mercado internacional.",
    outcome:
      "COMEXI cuenta ahora con materiales digitales alineados a su estatura como marca global dentro de su industria.",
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
    logoForceWhite: true,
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
