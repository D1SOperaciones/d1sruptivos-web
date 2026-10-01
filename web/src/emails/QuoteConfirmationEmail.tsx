import { Text } from "@react-email/components";
import { EmailLayout, textStyle } from "./EmailLayout";

/**
 * Response-time promise shown to the prospect.
 * TODO(contenido): validar con cliente. Armando must define the SLA
 * (e.g. "24 horas hábiles") before launch; it is NOT invented here.
 */
export const QUOTE_RESPONSE_SLA = "[PENDIENTE: SLA de respuesta]";

export interface QuoteConfirmationEmailProps {
  /** Sanitized first name, or `null` for a generic greeting (see firstNameOf). */
  firstName: string | null;
  services: string[];
}

/**
 * Confirmation for the prospect. Anti-abuse: it intentionally does NOT echo
 * the free-text message or company, so the form cannot be used to relay
 * arbitrary content to a third-party inbox from our domain. Only the first
 * name (only if it looks like a plain name) and the selected services (fixed
 * list) are included.
 */
export default function QuoteConfirmationEmail({ firstName, services }: QuoteConfirmationEmailProps) {
  return (
    <EmailLayout
      preview="Recibimos tu solicitud de cotización"
      title={firstName ? `¡Gracias, ${firstName}!` : "¡Gracias!"}
      footer="Recibiste este correo porque solicitaste una cotización en nuestro sitio. Si no fuiste tú, puedes ignorarlo."
    >
      <Text style={textStyle}>Recibimos tu solicitud de cotización.</Text>
      <Text style={textStyle}>
        Te contactamos en un plazo de {QUOTE_RESPONSE_SLA} para platicar sobre tu proyecto.
      </Text>
      <Text style={textStyle}>Servicios que nos compartiste: {services.join(", ")}.</Text>
      <Text style={textStyle}>Si quieres agregar algo, solo responde a este correo.</Text>
    </EmailLayout>
  );
}

QuoteConfirmationEmail.PreviewProps = {
  firstName: "Nombre",
  services: ["Desarrollo web", "Branding e identidad visual"],
} satisfies QuoteConfirmationEmailProps;
