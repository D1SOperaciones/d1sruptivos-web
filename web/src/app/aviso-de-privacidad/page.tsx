import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { privacyNotice } from "@/lib/legal";

export const metadata: Metadata = {
  title: `${privacyNotice.title} — D1SRUPTIVOS`,
  description: privacyNotice.description,
  // TODO(contenido): quitar noindex cuando el abogado apruebe el texto
  robots: { index: false, follow: true },
};

export default function PrivacyNoticePage() {
  return <LegalPage doc={privacyNotice} />;
}
