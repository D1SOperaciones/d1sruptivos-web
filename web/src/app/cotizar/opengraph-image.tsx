import { ImageResponse } from "next/og";
import {
  BrandCard,
  loadBrandMark,
  OG_CONTENT_TYPE,
  OG_SIZE,
} from "@/lib/og";

// Dedicated share card for the main conversion page (links sent by WhatsApp,
// DMs, ads) so it reads as a call to action instead of the generic brand card.
export const alt = "Cotiza tu proyecto con D1SRUPTIVOS";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-static";

export default async function CotizarOpengraphImage() {
  const markSrc = await loadBrandMark();

  return new ImageResponse(
    <BrandCard
      markSrc={markSrc}
      heading="Cotiza tu proyecto"
      subheading="D1SRUPTIVOS · Te impulsamos al éxito"
    />,
    { ...size },
  );
}
