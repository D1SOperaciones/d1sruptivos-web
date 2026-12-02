import Reveal from "./Reveal";
import Icon from "./Icon";

// TODO(contenido): validar con cliente. Los 3 testimonios (y sus 5 estrellas)
// son borradores: confirmar texto y permiso de publicación con cada marca.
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
    <section className="relative px-6 py-24">
      <div className="relative mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Lo que dicen de nosotros
          </h2>
        </Reveal>

        <div className="mt-14 grid gap-6 sm:grid-cols-3">
          {testimonials.map((testimonial, i) => (
            <Reveal key={testimonial.author} delay={i * 90}>
              <div className="flex h-full flex-col rounded-2xl border border-border bg-card p-6">
                <div aria-hidden="true" className="mb-4 flex gap-1 text-primary">
                  {Array.from({ length: 5 }).map((_, star) => (
                    <Icon key={star} name="star" size={18} filled />
                  ))}
                </div>
                <p className="flex-1 text-sm text-text-secondary italic">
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
