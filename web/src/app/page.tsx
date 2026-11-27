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
      <Services />
      <Portfolio />
      <Testimonials />
      <CtaFinal />
    </>
  );
}
