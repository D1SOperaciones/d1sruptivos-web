import type { NextConfig } from "next";
import { securityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Do not advertise the framework (X-Powered-By: Next.js).
  poweredByHeader: false,
  // Security headers on every route. Policy lives in src/lib/security-headers.ts.
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders() }];
  },
};

export default nextConfig;
