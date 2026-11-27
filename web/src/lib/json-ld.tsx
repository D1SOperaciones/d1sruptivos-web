/**
 * Typed JSON-LD (schema.org) helpers, rendered server-side as
 * `<script type="application/ld+json">` per the Next.js 16 JSON-LD guide.
 *
 * Types are hand-written for the few schema.org types this site uses instead
 * of adding `schema-dts` (a ~large type-only package for 5 shapes).
 *
 * Content rules: only real data from `data.ts` / `contact.ts`. No invented
 * address, opening hours, ratings or reviews.
 *
 * TODO(contenido): `FAQPage` cuando exista la sección de FAQ / "Cómo
 * trabajamos" (preguntas y respuestas reales, visibles en la página).
 */
import { tagLabels, socialLinks, type CaseStudy } from "@/lib/data";
import { CONTACT_EMAIL, CONTACT_PHONE, FOUNDING_YEAR, LOCATION } from "@/lib/contact";
import { DEFAULT_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

// ---------------------------------------------------------------------------
// Types (subset of schema.org)
// ---------------------------------------------------------------------------

interface NodeRef {
  "@id": string;
}

interface PostalAddress {
  "@type": "PostalAddress";
  addressLocality: string;
  addressRegion: string;
  addressCountry: string;
}

interface ImageObject {
  "@type": "ImageObject";
  url: string;
  width?: number;
  height?: number;
}

interface Organization {
  "@type": "Organization";
  "@id": string;
  name: string;
  url: string;
  logo?: ImageObject;
  image?: string;
  description?: string;
  slogan?: string;
  foundingDate?: string;
  email?: string;
  telephone?: string;
  address?: PostalAddress;
  sameAs?: string[];
}

/** Lightweight reference to a third-party organization (a client). */
interface OrganizationMention {
  "@type": "Organization";
  name: string;
  url?: string;
}

interface WebSite {
  "@type": "WebSite";
  "@id": string;
  name: string;
  url: string;
  inLanguage: string;
  publisher: NodeRef;
}

interface CreativeWork {
  "@type": "CreativeWork";
  "@id": string;
  name: string;
  headline: string;
  description: string;
  url: string;
  inLanguage: string;
  image?: string[];
  keywords?: string;
  genre?: string;
  creator: NodeRef & { "@type": "Organization"; name: string; url: string };
  about?: OrganizationMention;
  isPartOf: NodeRef;
}

interface ListItem {
  "@type": "ListItem";
  position: number;
  name: string;
  item?: string;
}

interface BreadcrumbList {
  "@type": "BreadcrumbList";
  itemListElement: ListItem[];
}

type JsonLdNode = Organization | WebSite | CreativeWork | BreadcrumbList;

export interface JsonLdGraph {
  "@context": "https://schema.org";
  "@graph": JsonLdNode[];
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

/**
 * Serializes JSON-LD for inline `<script>` use. `<` is escaped as `<` so
 * a value containing `</script>` cannot break out of the tag (XSS); the JSON
 * stays equivalent once parsed.
 */
export function serializeJsonLd(data: JsonLdGraph): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** Server Component: renders one JSON-LD block. */
export function JsonLd({ data }: { data: JsonLdGraph }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}

// ---------------------------------------------------------------------------
// Builders
// ---------------------------------------------------------------------------

const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
const LANGUAGE = "es-MX";

/**
 * Brand logo for search engines: the generated 512px icon (white isotipo on
 * brand blue). `public/logo.png` / `isotipo.png` are white on transparent and
 * would be invisible on Google's white background.
 */
const LOGO: ImageObject = {
  "@type": "ImageObject",
  url: `${SITE_URL}/icon/512`,
  width: 512,
  height: 512,
};

function absoluteUrl(path: string): string {
  return path.startsWith("http") ? path : `${SITE_URL}${path}`;
}

/**
 * `Organization` (not `LocalBusiness`/`ProfessionalService`): the agency only
 * publishes city/region, no street address or opening hours, which Google
 * requires for local business rich results. Upgrade the type once those exist.
 */
function organizationNode(): Organization {
  return {
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: SITE_NAME,
    url: SITE_URL,
    logo: LOGO,
    image: `${SITE_URL}/opengraph-image`,
    description: DEFAULT_DESCRIPTION,
    slogan: SITE_TAGLINE,
    foundingDate: String(FOUNDING_YEAR),
    email: CONTACT_EMAIL,
    telephone: CONTACT_PHONE.replace(/\s/g, ""),
    address: {
      "@type": "PostalAddress",
      addressLocality: LOCATION.locality,
      addressRegion: LOCATION.region,
      addressCountry: LOCATION.countryCode,
    },
    // Facebook is left out: the only link in the code is a "share" redirect,
    // not the canonical page URL. TODO(contenido): URL canónica de Facebook.
    sameAs: [socialLinks.instagram, socialLinks.behance],
  };
}

function websiteNode(): WebSite {
  return {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: LANGUAGE,
    publisher: { "@id": ORGANIZATION_ID },
  };
}

/** Home page: the organization and the website. */
export function homeJsonLd(): JsonLdGraph {
  return {
    "@context": "https://schema.org",
    "@graph": [organizationNode(), websiteNode()],
  };
}

/** Case study page: the work itself plus its breadcrumb trail. */
export function caseStudyJsonLd(project: CaseStudy): JsonLdGraph {
  const url = `${SITE_URL}/portafolio/${project.slug}`;
  const images = [
    `${url}/opengraph-image`,
    ...(project.image ? [absoluteUrl(project.image)] : []),
  ];
  const services = project.detailServices ?? project.tags.map((tag) => tagLabels[tag]);

  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CreativeWork",
        "@id": `${url}#work`,
        name: `${project.client} · Caso de éxito`,
        headline: project.headline,
        description: project.description,
        url,
        inLanguage: LANGUAGE,
        image: images,
        keywords: services.join(", "),
        genre: project.industry,
        creator: {
          "@type": "Organization",
          "@id": ORGANIZATION_ID,
          name: SITE_NAME,
          url: SITE_URL,
        },
        about: {
          "@type": "Organization",
          name: project.client,
          ...(project.website ? { url: project.website } : {}),
        },
        isPartOf: { "@id": WEBSITE_ID },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Inicio", item: SITE_URL },
          // There is no /portafolio index page (only the /#portafolio section),
          // so the trail goes straight from home to the case.
          { "@type": "ListItem", position: 2, name: project.client, item: url },
        ],
      },
    ],
  };
}
