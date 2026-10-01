import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";
import { buildPageMetadata } from "@/lib/seo";
import { privacyNotice } from "@/lib/legal";

export const metadata: Metadata = buildPageMetadata({
  title: privacyNotice.title,
  description: privacyNotice.description,
  path: "/aviso-de-privacidad",
  // TODO(contenido): quitar noindex cuando el abogado apruebe el texto
  robots: { index: false, follow: true },
});

export default function PrivacyNoticePage() {
  return <LegalPage doc={privacyNotice} />;
}
