import Link from "next/link";
import Reveal from "./Reveal";

export default function CtaFinal() {
  return (
    <section className="gradient-closing relative overflow-hidden px-6 py-28">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />

      <div className="relative mx-auto max-w-3xl text-center">
        <Reveal>
          <p className="text-balance font-heading text-3xl font-bold uppercase tracking-tight sm:text-4xl md:text-5xl">
            &ldquo;El éxito no ocurre por casualidad, se construye con estrategia,
            creatividad y pasión&rdquo;
          </p>
        </Reveal>

        <Reveal delay={100}>
          <p className="mx-auto mt-6 max-w-xl text-lg text-white/70">
            En D1SRUPTIVOS estamos listos para ser tu aliado digital y llevar tu
            marca al siguiente nivel.
          </p>
        </Reveal>

        <Reveal delay={200}>
          <Link
            href="/cotizar"
            data-whatsapp-avoid
            className="glow-cta mt-10 inline-flex rounded-full bg-primary px-10 py-4 text-sm font-semibold text-white hover:scale-105"
          >
            Comenzar proyecto
          </Link>
        </Reveal>
      </div>
    </section>
  );
}
