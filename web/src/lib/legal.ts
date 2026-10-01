// Structure for the legal pages. This file contains NO legal text: every section
// only lists the topics the lawyer must cover, next to a visible
// `[PENDIENTE: abogado]` marker. Replace `checklist` with `paragraphs` once the
// lawyer delivers the approved wording.
// TODO(contenido): reemplazar los marcadores con el texto aprobado por el abogado.

export const LEGAL_PENDING_MARKER = "[PENDIENTE: abogado]";

export interface LegalSection {
  /** Anchor id used by the table of contents (`#id`). */
  id: string;
  title: string;
  /** Approved legal paragraphs. Empty until the lawyer delivers the text. */
  paragraphs: string[];
  /** Topics the lawyer must cover in this section (internal guidance, not legal text). */
  checklist: string[];
}

export interface LegalDocument {
  title: string;
  description: string;
  /** ISO date (YYYY-MM-DD) of the last approved revision, or null while pending. */
  lastUpdated: string | null;
  sections: LegalSection[];
}

export const privacyNotice: LegalDocument = {
  title: "Aviso de privacidad",
  description:
    "Cómo D1SRUPTIVOS trata los datos personales que compartes con nosotros a través de este sitio.",
  lastUpdated: null,
  sections: [
    {
      id: "responsable",
      title: "Identidad y domicilio del responsable",
      paragraphs: [],
      checklist: [
        "Nombre o razón social del responsable.",
        "Domicilio para oír y recibir notificaciones.",
        "Medio de contacto del área o persona responsable de datos personales.",
      ],
    },
    {
      id: "datos-recabados",
      title: "Datos personales que recabamos",
      paragraphs: [],
      checklist: [
        "Datos que se capturan en el formulario de /cotizar: nombre completo, empresa o marca, email, teléfono o WhatsApp, servicios de interés, presupuesto estimado (opcional) y mensaje sobre el proyecto.",
        "Datos que se obtienen de forma automática (cookies, analítica): definir cuáles.",
        "Confirmar si se recaban datos personales sensibles.",
      ],
    },
    {
      id: "finalidades",
      title: "Finalidades del tratamiento",
      paragraphs: [],
      checklist: [
        "Finalidades primarias (necesarias para la relación con el titular), p. ej. dar seguimiento a la solicitud de cotización.",
        "Finalidades secundarias (no necesarias), p. ej. envío de comunicaciones comerciales.",
        "Mecanismo para que el titular se niegue a las finalidades secundarias.",
      ],
    },
    {
      id: "transferencias",
      title: "Transferencias y encargados",
      paragraphs: [],
      checklist: [
        "CRM GoHighLevel (gestión de prospectos).",
        "Proveedor de correo electrónico transaccional: confirmar cuál.",
        "Herramientas de analítica web: confirmar cuáles.",
        "Distinguir transferencias que requieren consentimiento de las que no, y si los datos salen del país.",
      ],
    },
    {
      id: "derechos-arco",
      title: "Derechos ARCO",
      paragraphs: [],
      checklist: [
        "Derechos de acceso, rectificación, cancelación y oposición.",
        "Medio para presentar la solicitud y requisitos que debe contener.",
        "Plazos de respuesta.",
      ],
    },
    {
      id: "revocacion",
      title: "Revocación del consentimiento",
      paragraphs: [],
      checklist: [
        "Procedimiento para revocar el consentimiento.",
        "Opciones para limitar el uso o la divulgación de los datos.",
      ],
    },
    {
      id: "cookies",
      title: "Uso de cookies y tecnologías de rastreo",
      paragraphs: [],
      checklist: [
        "Cookies y tecnologías similares que usa el sitio y su finalidad.",
        "Datos que se obtienen a través de ellas.",
        "Cómo deshabilitarlas o gestionar las preferencias.",
      ],
    },
    {
      id: "cambios",
      title: "Cambios al aviso de privacidad",
      paragraphs: [],
      checklist: ["Medio por el que se comunicarán las modificaciones al aviso."],
    },
  ],
};

export const termsOfUse: LegalDocument = {
  title: "Términos de uso",
  description: "Condiciones para el uso del sitio web de D1SRUPTIVOS.",
  lastUpdated: null,
  sections: [
    {
      id: "aceptacion",
      title: "Aceptación de los términos",
      paragraphs: [],
      checklist: ["Alcance de los términos y cómo se aceptan al usar el sitio."],
    },
    {
      id: "uso-del-sitio",
      title: "Uso del sitio",
      paragraphs: [],
      checklist: ["Usos permitidos y prohibidos del sitio y sus formularios."],
    },
    {
      id: "propiedad-intelectual",
      title: "Propiedad intelectual",
      paragraphs: [],
      checklist: [
        "Titularidad de marcas, logotipos y contenidos de D1SRUPTIVOS.",
        "Tratamiento de las marcas y materiales de clientes mostrados en el portafolio.",
      ],
    },
    {
      id: "cotizaciones",
      title: "Cotizaciones no vinculantes",
      paragraphs: [],
      checklist: [
        "Naturaleza de las solicitudes enviadas desde /cotizar y de las propuestas que se generen a partir de ellas.",
      ],
    },
    {
      id: "responsabilidad",
      title: "Limitación de responsabilidad",
      paragraphs: [],
      checklist: ["Alcance y límites de la responsabilidad sobre el sitio y su contenido."],
    },
    {
      id: "enlaces-terceros",
      title: "Enlaces a sitios de terceros",
      paragraphs: [],
      checklist: [
        "Enlaces a sitios de clientes y redes sociales (Instagram, Facebook, Behance).",
      ],
    },
    {
      id: "ley-aplicable",
      title: "Ley aplicable y jurisdicción",
      paragraphs: [],
      checklist: ["Legislación aplicable y tribunales competentes."],
    },
    {
      id: "contacto",
      title: "Contacto",
      paragraphs: [],
      checklist: ["Medio de contacto oficial para dudas sobre estos términos."],
    },
  ],
};
