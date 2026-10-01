import Reveal from "./Reveal";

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
      </div>
    </section>
  );
}
