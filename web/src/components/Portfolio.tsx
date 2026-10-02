import Link from "next/link";
import Reveal from "./Reveal";
import Tag from "./Tag";
import PortfolioMedia from "./PortfolioMedia";
import { caseStudies } from "@/lib/data";

export default function Portfolio() {
  return (
    <section id="portafolio" className="relative overflow-hidden bg-bg-dark px-6 py-24">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(40% 40% at 88% 6%, rgba(0,0,255,0.22) 0%, rgba(0,0,255,0) 70%)",
        }}
      />

      <div className="relative mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Casos de éxito
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-center text-lg text-white/60">
            Marcas reales con las que hemos construido resultados reales.
          </p>
        </Reveal>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {caseStudies.map((project, i) => (
            <Reveal key={project.slug} delay={(i % 3) * 90}>
              <Link
                href={`/portafolio/${project.slug}`}
                className="group flex h-full flex-col rounded-2xl border border-white/10 bg-[#242424] p-6 transition-colors hover:border-primary/50"
              >
                <div className="mb-4 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-heading text-lg font-bold uppercase">
                      {project.client}
                    </h3>
                    <p className="text-xs text-white/50">{project.industry}</p>
                  </div>
                </div>

                <div className="mb-4 flex flex-wrap gap-2">
                  {project.tags.map((tag) => (
                    <Tag key={tag}>{tag}</Tag>
                  ))}
                </div>

                <p className="mb-6 flex-1 text-sm text-white/70">
                  {project.description}
                </p>

                <PortfolioMedia
                  client={project.client}
                  image={project.image}
                  logo={project.logo}
                  logoForceWhite={project.logoForceWhite}
                />

                <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-primary-on-dark">
                  Ver caso completo
                  <span className="transition-transform group-hover:translate-x-1">
                    →
                  </span>
                </span>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
