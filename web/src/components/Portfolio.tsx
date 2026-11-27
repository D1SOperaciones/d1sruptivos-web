import Link from "next/link";
import Reveal from "./Reveal";
import Tag from "./Tag";
import PortfolioMedia from "./PortfolioMedia";
import { caseStudies } from "@/lib/data";
import Icon from "./Icon";

export default function Portfolio() {
  return (
    <section id="portafolio" className="relative overflow-x-clip px-6 py-24">
      <div className="relative mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Casos de éxito
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-center text-lg text-text/60">
            Marcas reales con las que hemos construido resultados reales.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {caseStudies.map((project, i) => (
            <Reveal key={project.slug} delay={(i % 3) * 90} className="relative">
              <div
                aria-hidden
                className="pointer-events-none absolute -inset-x-8 -bottom-10 -z-10 h-1/2"
                style={{
                  background:
                    "radial-gradient(50% 60% at 50% 70%, rgba(0,0,255,0.4) 0%, rgba(0,0,255,0) 100%)",
                }}
              />
              <Link
                href={`/portafolio/${project.slug}`}
                className="group flex h-full flex-col rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/50"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-lg font-bold uppercase">
                      {project.client}
                    </h3>
                    <p className="text-xs text-text-tertiary">{project.industry}</p>
                  </div>
                </div>

                <div className="mb-4 flex flex-wrap gap-2">
                  {project.tags.map((tag) => (
                    <Tag key={tag}>{tag}</Tag>
                  ))}
                </div>

                <p className="mb-6 flex-1 text-sm text-text-secondary">
                  {project.description}
                </p>

                <PortfolioMedia
                  client={project.client}
                  image={project.image}
                  logo={project.cardLogo ?? project.logo}
                  color={project.cardColor ?? project.brandColor}
                  ink={project.cardInk ?? "#FFFFFF"}
                  originalOnHover={project.cardOriginalLogo}
                />

                <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-text group-hover:underline group-hover:decoration-primary group-hover:decoration-2 group-hover:underline-offset-4">
                  Ver caso completo
                  <Icon
                    name="arrow_forward"
                    size={18}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
