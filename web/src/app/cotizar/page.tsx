import type { Metadata } from "next";
import { buildPageMetadata } from "@/lib/seo";
import { isStrictEnvironment } from "@/lib/quote/config";
import { resolveTurnstileSiteKey } from "@/lib/quote/turnstile";
import QuoteForm from "./QuoteForm";

export const metadata: Metadata = buildPageMetadata({
  title: "Cotiza tu proyecto",
  description:
    "Cuéntanos sobre tu marca y tu proyecto. Te contactamos para armar una propuesta a tu medida.",
  path: "/cotizar",
  hasOwnOgImage: true,
});

export default function CotizarPage() {
  return (
    <section className="relative overflow-hidden bg-bg-dark px-6 py-20 sm:py-28">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(50% 40% at 50% 0%, rgba(0,0,255,0.25) 0%, rgba(0,0,255,0) 70%)",
        }}
      />

      <div className="relative mx-auto max-w-2xl">
        <h1 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl">
          Cotiza tu proyecto
        </h1>
        <p className="mx-auto mt-5 max-w-lg text-center text-lg text-white/60">
          Cuéntanos sobre tu marca y lo que necesitas. Revisamos tu solicitud y te
          contactamos para armar una propuesta a tu medida.
        </p>

        <div className="mt-12">
          <QuoteForm turnstileSiteKey={resolveTurnstileSiteKey(isStrictEnvironment())} />
        </div>
      </div>
    </section>
  );
}
