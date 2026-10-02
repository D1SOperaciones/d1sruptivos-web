import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // AVIF first (smallest), WebP as fallback; the optimizer picks the first
    // format the browser accepts. Originals in public/clients are already
    // capped at 2400 px by scripts/optimize-images.mjs.
    formats: ["image/avif", "image/webp"],
  },
};

export default nextConfig;
