import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

export const brand = {
  name: "D1SRUPTIVOS",
  primary: "#0000ff",
  dark: "#1a1a1a",
  light: "#d9d9d9",
  // #1a1a1a at 80% over white (email clients do not support color-mix).
  muted: "#484848",
  border: "#d9d9d9",
} as const;

const fontFamily =
  "Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * Shared shell for every transactional email: light background (legible in
 * any client, incl. forced dark mode), brand-blue header bar with the name.
 * All dynamic values are rendered as React text nodes, so they are escaped.
 */
export function EmailLayout({
  preview,
  title,
  children,
  footer,
}: {
  preview: string;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <Html lang="es">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: brand.light, margin: 0, padding: "24px 0", fontFamily }}>
        <Container
          style={{
            backgroundColor: "#ffffff",
            border: `1px solid ${brand.border}`,
            borderRadius: 12,
            maxWidth: 600,
            overflow: "hidden",
          }}
        >
          <Section style={{ backgroundColor: brand.primary, padding: "20px 28px" }}>
            <Text
              style={{
                color: "#ffffff",
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: 2,
                margin: 0,
              }}
            >
              {brand.name}
            </Text>
          </Section>
          <Section style={{ padding: "28px" }}>
            <Heading
              as="h1"
              style={{ color: brand.dark, fontSize: 22, lineHeight: "30px", margin: "0 0 16px" }}
            >
              {title}
            </Heading>
            {children}
          </Section>
          <Hr style={{ borderColor: brand.border, margin: 0 }} />
          <Section style={{ padding: "16px 28px" }}>
            <Text style={{ color: brand.muted, fontSize: 12, lineHeight: "18px", margin: 0 }}>
              {footer ?? `${brand.name} · Agencia digital`}
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  );
}

export const textStyle = {
  color: brand.dark,
  fontSize: 15,
  lineHeight: "24px",
  margin: "0 0 12px",
} as const;
