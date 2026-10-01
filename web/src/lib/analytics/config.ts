/**
 * Public tracking IDs, read from `NEXT_PUBLIC_*` env vars (inlined at build
 * time; they are public identifiers, not secrets). Invalid or missing value
 * -> null -> the vendor is never loaded. See web/.env.example.
 */

function readId(raw: string | undefined, pattern: RegExp, name: string): string | null {
  const value = raw?.trim();
  if (!value) return null;
  if (!pattern.test(value)) {
    if (typeof window === "undefined") {
      console.warn(`[analytics] ignoring invalid ${name}: expected ${pattern}`);
    }
    return null;
  }
  return value;
}

/** GA4 Measurement ID, e.g. "G-ABC123XYZ". */
export const GA_MEASUREMENT_ID = readId(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID,
  /^G-[A-Z0-9]{4,20}$/,
  "NEXT_PUBLIC_GA_MEASUREMENT_ID",
);

/** Meta Pixel (dataset) ID, digits only, e.g. "123456789012345". */
export const META_PIXEL_ID = readId(
  process.env.NEXT_PUBLIC_META_PIXEL_ID,
  /^\d{8,20}$/,
  "NEXT_PUBLIC_META_PIXEL_ID",
);

/** True in `next dev` (events are logged to the console there). */
export const IS_DEV = process.env.NODE_ENV === "development";
