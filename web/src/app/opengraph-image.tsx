import { ImageResponse } from "next/og";
import {
  BrandCard,
  DEFAULT_OG_HEADING,
  DEFAULT_OG_SUBHEADING,
  loadBrandMark,
  OG_CONTENT_TYPE,
  OG_SIZE,
} from "@/lib/og";

export const alt = "D1SRUPTIVOS — Te impulsamos al éxito";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-static";

export default async function OpengraphImage() {
  const markSrc = await loadBrandMark();

  return new ImageResponse(
    <BrandCard
      markSrc={markSrc}
      heading={DEFAULT_OG_HEADING}
      subheading={DEFAULT_OG_SUBHEADING}
    />,
    { ...size },
  );
}
