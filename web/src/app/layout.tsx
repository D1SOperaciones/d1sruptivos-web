import type { Metadata, Viewport } from "next";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ConsentBanner from "@/components/consent/ConsentBanner";
import ConsentModeDefault from "@/components/consent/ConsentModeDefault";
import GoogleAnalytics from "@/components/analytics/GoogleAnalytics";
import AnalyticsClickTracker from "@/components/analytics/AnalyticsClickTracker";
import MetaPixel from "@/components/analytics/MetaPixel";
import { GA_MEASUREMENT_ID, META_PIXEL_ID } from "@/lib/analytics/config";
import WhatsAppButton from "@/components/WhatsAppButton";
import AttributionTracker from "@/app/cotizar/AttributionTracker";
import { SITE_URL } from "@/lib/site";
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  SITE_LOCALE,
  SITE_NAME,
  BRAND_BG_DARK,
  TITLE_TEMPLATE,
} from "@/lib/seo";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

// Defaults inherited by routes that do not override them (e.g. the 404).
// No `alternates.canonical` or `openGraph.url` here on purpose: they would be
// inherited by every child route and point all of them to the home page.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: TITLE_TEMPLATE,
  },
  description: DEFAULT_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    siteName: SITE_NAME,
    locale: SITE_LOCALE,
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
};

// Icons come from the file conventions (app/favicon.ico, icon.tsx,
// apple-icon.tsx) and the manifest from app/manifest.ts.

export const viewport: Viewport = {
  themeColor: BRAND_BG_DARK,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${fontVariables} h-full antialiased`}
    >
      <head>
        {/* Must stay first: Consent Mode v2 defaults before any tag. */}
        <ConsentModeDefault />
      </head>
      <body className="flex min-h-full flex-col bg-bg-dark text-white">
        {/* First focusable element of every page (WCAG 2.4.1 Bypass Blocks). */}
        <a
          href="#contenido"
          className="sr-only rounded-full bg-primary px-5 py-3 text-sm font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100]"
        >
          Saltar al contenido
        </a>
        {/* Early in the DOM so keyboard users reach it right after the skip link; fixed, no CLS. */}
        <ConsentBanner />
        <Nav />
        {/* tabIndex -1: focus target of the skip link (no visible ring, see globals.css). */}
        <main id="contenido" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <Footer />
        {/* Consent-gated: renders nothing until the visitor opts in. */}
        {GA_MEASUREMENT_ID && <GoogleAnalytics measurementId={GA_MEASUREMENT_ID} />}
        {META_PIXEL_ID && <MetaPixel pixelId={META_PIXEL_ID} />}
        <AnalyticsClickTracker />
        {/* First-touch UTMs for /cotizar (sessionStorage, no cookies). */}
        <AttributionTracker />
        <WhatsAppButton />
      </body>
    </html>
  );
}
