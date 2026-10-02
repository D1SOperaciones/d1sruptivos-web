import Reveal from "./Reveal";

const testimonials = [
  {
    quote:
      "D1SRUPTIVOS le dio a Sunflower Garden una imagen digital a la altura de lo que ofrecemos en tienda. El sitio web y las campañas nos han traído clientes nuevos cada semana.",
    author: "Sunflower Garden",
  },
  {
    quote:
      "Nos ayudaron a ordenar nuestras redes y a tener un catálogo en línea que de verdad vende. El acompañamiento fue cercano en todo momento, no solo entregaron y se fueron.",
    author: "Romero Flower Shop",
  },
  {
    quote:
      "Necesitábamos un sitio que transmitiera confianza sin perder modernidad, y eso fue justo lo que construyeron. El resultado superó lo que teníamos en mente.",
    author: "MiLoveUp",
  },
];

export default function Testimonials() {
  return (
    <section className="relative overflow-hidden bg-bg-light px-6 py-24 text-[#1a1a1a]">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid-invert" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(45% 40% at 8% 100%, rgba(0,0,255,0.1) 0%, rgba(0,0,255,0) 70%)",
        }}
      />

      <div className="relative mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Lo que dicen de nosotros
          </h2>
        </Reveal>

        <div className="mt-14 grid gap-6 sm:grid-cols-3">
          {testimonials.map((testimonial, i) => (
            <Reveal key={testimonial.author} delay={i * 90}>
              <div className="flex h-full flex-col rounded-2xl bg-white/70 p-6">
                <div aria-hidden="true" className="mb-4 flex gap-1 text-primary">
                  {Array.from({ length: 5 }).map((_, star) => (
                    <StarIcon key={star} />
                  ))}
                </div>
                <p className="flex-1 text-sm text-[#1a1a1a]/70 italic">
                  &ldquo;{testimonial.quote}&rdquo;
                </p>
                <p className="mt-4 text-sm font-semibold">{testimonial.author}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function StarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z" />
    </svg>
  );
}
