import { Link, Section, Text } from "@react-email/components";
import type { QuoteAttribution } from "@/lib/quote-schema";
import { EmailLayout, brand, textStyle } from "./EmailLayout";

export interface QuoteInternalEmailProps {
  name: string;
  company: string;
  email: string;
  phone: string;
  services: string[];
  budget: string;
  message: string;
  submittedAt: string;
  reference: string;
  /** Why this email exists (backup of the CRM), shown first. */
  notice?: string;
  attribution?: QuoteAttribution;
  /** Canonical site URL, to show the landing page as an absolute URL. */
  siteUrl?: string;
}

const labelStyle = {
  color: brand.muted,
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: 1,
  textTransform: "uppercase",
  margin: "0 0 2px",
} as const;

const valueStyle = { ...textStyle, margin: "0 0 16px" } as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Section>
      <Text style={labelStyle}>{label}</Text>
      <Text style={valueStyle}>{children}</Text>
    </Section>
  );
}

function originLines(attribution: QuoteAttribution | undefined, siteUrl: string): string[] {
  const a = attribution ?? {};
  return [
    a.utmSource && `utm_source: ${a.utmSource}`,
    a.utmMedium && `utm_medium: ${a.utmMedium}`,
    a.utmCampaign && `utm_campaign: ${a.utmCampaign}`,
    a.utmTerm && `utm_term: ${a.utmTerm}`,
    a.utmContent && `utm_content: ${a.utmContent}`,
    a.gclid && `gclid: ${a.gclid}`,
    a.fbclid && `fbclid: ${a.fbclid}`,
    a.landingPage && `Landing: ${siteUrl}${a.landingPage}`,
    a.referrer && `Referrer: ${a.referrer}`,
  ].filter((line): line is string => typeof line === "string");
}

/**
 * Internal notification for the team (backup when GoHighLevel did not take
 * the lead). Reply-To is set to the prospect. Every value is a React text
 * node, so it is HTML-escaped.
 */
export default function QuoteInternalEmail(props: QuoteInternalEmailProps) {
  const telHref = `tel:${props.phone.replace(/[^\d+]/g, "")}`;
  const origin = originLines(props.attribution, props.siteUrl ?? "");
  return (
    <EmailLayout
      preview={`Nueva cotización de ${props.company}`}
      title="Nueva solicitud de cotización"
      footer={`Ref. ${props.reference} · Recibida ${props.submittedAt} · Responde a este correo para escribirle al prospecto.`}
    >
      {props.notice && (
        <Text
          style={{
            ...valueStyle,
            backgroundColor: brand.light,
            borderLeft: `4px solid ${brand.primary}`,
            borderRadius: 8,
            padding: "10px 12px",
            fontWeight: 600,
          }}
        >
          {props.notice}
        </Text>
      )}
      <Row label="Nombre">{props.name}</Row>
      <Row label="Empresa / marca">{props.company}</Row>
      <Row label="Email">
        <Link href={`mailto:${props.email}`} style={{ color: brand.primary }}>
          {props.email}
        </Link>
      </Row>
      <Row label="Teléfono / WhatsApp">
        <Link href={telHref} style={{ color: brand.primary }}>
          {props.phone}
        </Link>
      </Row>
      <Row label="Servicios">{props.services.join(", ")}</Row>
      <Row label="Presupuesto">{props.budget || "No indicado"}</Row>
      <Section>
        <Text style={labelStyle}>Proyecto</Text>
        <Text style={{ ...valueStyle, whiteSpace: "pre-wrap" }}>{props.message}</Text>
      </Section>
      <Section>
        <Text style={labelStyle}>Origen</Text>
        <Text style={{ ...valueStyle, whiteSpace: "pre-wrap" }}>
          {origin.length > 0 ? origin.join("\n") : "Directo / sin UTM"}
        </Text>
      </Section>
    </EmailLayout>
  );
}

QuoteInternalEmail.PreviewProps = {
  name: "Nombre de prueba",
  company: "Empresa de prueba",
  email: "prueba@example.com",
  phone: "+52 33 0000 0000",
  services: ["Desarrollo web"],
  budget: "",
  message: "Mensaje de prueba.\nSegunda línea.",
  submittedAt: "2026-01-01 10:00",
  reference: "00000000-0000-4000-8000-000000000000",
  notice: "Respaldo: GoHighLevel no recibió este lead.",
  attribution: { utmSource: "google", utmMedium: "cpc", landingPage: "/" },
  siteUrl: "https://www.example.com",
} satisfies QuoteInternalEmailProps;
