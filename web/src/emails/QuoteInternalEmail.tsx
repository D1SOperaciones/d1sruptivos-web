import { Link, Section, Text } from "@react-email/components";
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
  simulatedCrm?: boolean;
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

/** Internal notification for the team. Reply-To is set to the prospect. */
export default function QuoteInternalEmail(props: QuoteInternalEmailProps) {
  const telHref = `tel:${props.phone.replace(/[^\d+]/g, "")}`;
  return (
    <EmailLayout
      preview={`Nueva cotización de ${props.company}`}
      title="Nueva solicitud de cotización"
      footer={`Ref. ${props.reference} · Recibida ${props.submittedAt} · Responde a este correo para escribirle al prospecto.`}
    >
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
} satisfies QuoteInternalEmailProps;
