import type { Metadata } from "next";
import Hero from "@/components/Hero";
import About from "@/components/About";
import Services from "@/components/Services";
import Portfolio from "@/components/Portfolio";
import Testimonials from "@/components/Testimonials";
import CtaFinal from "@/components/CtaFinal";
import { homeJsonLd, JsonLd } from "@/lib/json-ld";
import { buildPageMetadata, DEFAULT_DESCRIPTION, DEFAULT_TITLE } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  absoluteTitle: DEFAULT_TITLE,
  description: DEFAULT_DESCRIPTION,
  path: "/",
  // app/opengraph-image.tsx lives in this same segment.
  hasOwnOgImage: true,
});

export default function Home() {
  return (
    <>
      <JsonLd data={homeJsonLd()} />
      <Hero />
      <About />
      <div className="relative overflow-hidden bg-bg-dark">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid-flow" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(40% 14% at 12% 4%, rgba(0,0,255,0.22) 0%, rgba(0,0,255,0) 70%), radial-gradient(40% 14% at 88% 46%, rgba(0,0,255,0.22) 0%, rgba(0,0,255,0) 70%)",
          }}
        />
        <Services />
        <Portfolio />
      </div>
      <Testimonials />
      <CtaFinal />
    </>
  );
}
