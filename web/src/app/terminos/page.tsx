import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { termsOfUse } from "@/lib/legal";

export const metadata: Metadata = buildPageMetadata({
  title: termsOfUse.title,
  description: termsOfUse.description,
  path: "/terminos",
  // TODO(contenido): quitar noindex cuando el abogado apruebe el texto
  robots: { index: false, follow: true },
});

export default function TermsPage() {
  return <LegalPage doc={termsOfUse} />;
}
