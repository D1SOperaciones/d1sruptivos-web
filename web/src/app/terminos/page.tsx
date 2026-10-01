import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { termsOfUse } from "@/lib/legal";

export const metadata: Metadata = {
  title: `${termsOfUse.title} — D1SRUPTIVOS`,
  description: termsOfUse.description,
  // TODO(contenido): quitar noindex cuando el abogado apruebe el texto
  robots: { index: false, follow: true },
};

export default function TermsPage() {
  return <LegalPage doc={termsOfUse} />;
}
