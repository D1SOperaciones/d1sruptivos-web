import Image from "next/image";
import Link from "next/link";
import Enter from "./Enter";
import ClientMarquee from "./ClientMarquee";

export default function Hero() {
  return (
    <section className="relative overflow-hidden bg-bg-dark px-6 pt-24 pb-20 sm:pt-32">
      {/* Layered background: grid + glow + giant watermark brain */}
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(55% 45% at 50% 0%, rgba(0,0,255,0.35) 0%, rgba(0,0,255,0) 70%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(40% 35% at 88% 15%, rgba(0,0,255,0.22) 0%, rgba(0,0,255,0) 70%)",
        }}
      />
      {/* Largest element painted in the hero on mobile (measured LCP): load it
          eagerly with high priority instead of the default lazy loading. */}
      <Image
        aria-hidden
        src="/cerebro-blanco.svg"
        alt=""
        width={900}
        height={760}
        loading="eager"
        fetchPriority="high"
        className="pointer-events-none absolute top-1/2 left-1/2 w-[140%] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.04] select-none sm:w-[70%]"
      />

      <div className="relative mx-auto flex max-w-4xl flex-col items-center text-center">
        <Enter>
          <div className="relative">
            <div
              aria-hidden
              className="animate-pulse-glow absolute inset-0 -z-10 blur-2xl"
              style={{
                background:
                  "radial-gradient(closest-side, rgba(0,0,255,0.45), transparent)",
              }}
            />
            <Image
              src="/cerebro-blanco.svg"
              alt=""
              width={90}
              height={76}
              loading="eager"
              className="animate-float mx-auto mb-6 h-auto w-14 sm:w-20"
            />
          </div>
        </Enter>

        <Enter delay={140}>
          <h1 className="text-balance font-heading text-6xl leading-[0.95] font-bold tracking-tight uppercase sm:text-7xl md:text-8xl">
            D<span className="text-primary-on-dark-large">1</span>SRUPTIVOS
          </h1>
        </Enter>

        <Enter delay={220}>
          <p className="mt-5 text-2xl font-medium text-primary-on-dark-large sm:text-3xl">
            Te impulsamos al éxito
          </p>
        </Enter>

        <Enter delay={300}>
          <p className="mt-6 max-w-xl text-balance text-lg text-white/70">
            En D1SRUPTIVOS creemos que las marcas con visión necesitan estrategias
            disruptivas para destacar en un mercado competitivo. Impulsamos tu
            negocio al éxito con soluciones creativas, medibles y hechas a tu
            medida.
          </p>
        </Enter>

        <Enter delay={380}>
          <div className="mt-10 flex flex-col gap-4 sm:flex-row">
            <Link
              href="/cotizar"
              data-whatsapp-avoid
              className="glow-cta group rounded-full bg-primary px-8 py-3.5 text-sm font-semibold text-white hover:scale-105"
            >
              Cotiza tu proyecto
              <span className="ml-1 inline-block transition-transform group-hover:translate-x-1">
                →
              </span>
            </Link>
            <a
              href="#portafolio"
              className="rounded-full border border-white/20 px-8 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              Ver portafolio
            </a>
          </div>
        </Enter>

        <Enter delay={460} className="w-full">
          <p className="mt-16 text-xs font-semibold tracking-widest text-white/60 uppercase">
            Marcas que confían en nosotros
          </p>
          <ClientMarquee />
        </Enter>
      </div>
    </section>
  );
}
