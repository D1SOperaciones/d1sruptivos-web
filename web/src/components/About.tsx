import Image from "next/image";
import Reveal from "./Reveal";

/*
 * width/height = largest rendered size (sm breakpoint), keeping each PNG's
 * aspect ratio (manychat 576x255, kommo 405x177, meta 600x127, shopify
 * 600x101). next/image builds its 1x/2x srcset from them, so the browser gets
 * a ~150-230px AVIF/WebP instead of the 600px original.
 */
const partners = [
  { name: "Manychat Agency Partner", src: "/partners/manychat.png", width: 145, height: 64, className: "h-14 sm:h-16" },
  { name: "Kommo Partner", src: "/partners/kommo.png", width: 146, height: 64, className: "h-14 sm:h-16" },
  { name: "Meta", src: "/partners/meta.png", width: 170, height: 36, className: "h-8 sm:h-9" },
  { name: "Shopify Partners", src: "/partners/shopify-partners.png", width: 226, height: 38, className: "h-8 sm:h-[38px]" },
];

const pillars = [
  {
    title: "Estrategia",
    description: "Cada pieza responde a un objetivo de negocio, no solo a una idea bonita.",
  },
  {
    title: "Creatividad",
    description: "Soluciones disruptivas que hacen que tu marca destaque en un mercado saturado.",
  },
  {
    title: "Resultados medibles",
    description: "Definimos métricas claras para saber qué funciona y qué hay que ajustar.",
  },
  {
    title: "Soluciones a medida",
    description: "Nada de plantillas genéricas: diseñamos a partir de tu marca y tu audiencia.",
  },
];

export default function About() {
  return (
    <section
      id="nosotros"
      className="relative overflow-hidden bg-bg-light px-6 py-24 text-[#1a1a1a]"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid-invert" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(45% 40% at 90% 0%, rgba(0,0,255,0.12) 0%, rgba(0,0,255,0) 70%)",
        }}
      />

      <div className="relative mx-auto max-w-5xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Sobre nosotros
          </h2>
          <p className="mx-auto mt-8 max-w-3xl text-center text-lg text-[#1a1a1a]/80 sm:text-xl">
            En D1SRUPTIVOS creemos que las marcas con visión necesitan estrategias
            disruptivas para destacar en un mercado competitivo. Nuestra meta es
            simple: impulsar el negocio de nuestros clientes al éxito con
            soluciones creativas, medibles y hechas a su medida.
          </p>
        </Reveal>

        <div className="mt-16 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((pillar, i) => (
            <Reveal key={pillar.title} delay={i * 80}>
              <div className="h-full rounded-2xl bg-white/60 p-8 backdrop-blur-sm">
                <div className="mb-4 h-2 w-12 rounded-full bg-primary" />
                <h3 className="font-heading text-xl font-bold uppercase">
                  {pillar.title}
                </h3>
                <p className="mt-3 text-base text-[#1a1a1a]/70">{pillar.description}</p>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delay={120}>
          <div className="mt-20 text-center">
            {/* /70 (5.4:1 on #d9d9d9) instead of /50 (3.1:1) to stay AA. */}
            <p className="text-sm font-semibold tracking-widest text-[#1a1a1a]/70 uppercase">
              Certificaciones
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-14 gap-y-8">
              {partners.map((partner) => (
                <Image
                  key={partner.name}
                  src={partner.src}
                  alt={partner.name}
                  width={partner.width}
                  height={partner.height}
                  className={`w-auto opacity-40 ${partner.className}`}
                />
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
