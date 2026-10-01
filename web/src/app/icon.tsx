import { renderBrandIcon } from "@/lib/brand-icon";

/**
 * Browser / PWA icons generated from the isotipo at build time.
 * URLs: /icon/32, /icon/192, /icon/512 (the last two are used by manifest.ts).
 * The legacy /favicon.ico lives next to this file as a static asset.
 */
const ICON_SIZES = [32, 192, 512] as const;

export function generateImageMetadata() {
  return ICON_SIZES.map((size) => ({
    id: String(size),
    size: { width: size, height: size },
    contentType: "image/png",
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const size = Number(await id);
  return renderBrandIcon(size, { rounded: true });
}
