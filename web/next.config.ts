import type { NextConfig } from "next";
import { legacyRedirectRules } from "./src/lib/legacy-redirects";

const nextConfig: NextConfig = {
  // 301 from the previous sites' URLs (docs/redirecciones-301.md).
  async redirects() {
    return legacyRedirectRules();
  },
};

export default nextConfig;
