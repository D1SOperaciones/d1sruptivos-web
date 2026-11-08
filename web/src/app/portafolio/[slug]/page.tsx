import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Reveal from "@/components/Reveal";
import Enter from "@/components/Enter";
import Tag from "@/components/Tag";
import StatBadge from "@/components/StatBadge";
import ServicesSun from "@/components/ServicesSun";
import ServicesWheel from "@/components/ServicesWheel";
import WheelStage from "@/components/WheelStage";
import CaseStudyTimeline from "@/components/CaseStudyTimeline";
import DecorativeSvg from "@/components/DecorativeSvg";
import ImpulsamosMarquee from "@/components/ImpulsamosMarquee";
import Icon from "@/components/Icon";
import { caseStudies, tagLabels } from "@/lib/data";
import { readableTextOn } from "@/lib/contrast";
import { caseStudyJsonLd, JsonLd } from "@/lib/json-ld";
import { buildPageMetadata, caseStudyDescription, caseStudyTitle } from "@/lib/seo";

interface PageProps {
  params: Promise<{ slug: string }>;
}

// All case studies are known at build time: unknown slugs return a 404
// without rendering on demand.
export const dynamicParams = false;

export function generateStaticParams() {
  return caseStudies.map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = caseStudies.find((c) => c.slug === slug);
  if (!project) return {};

  return buildPageMetadata({
    title: caseStudyTitle(project),
    description: caseStudyDescription(project),
    path: `/portafolio/${project.slug}`,
    openGraphType: "article",
    hasOwnOgImage: true,
  });
}

export default async function CaseStudyPage({ params }: PageProps) {
  const { slug } = await params;
  const index = caseStudies.findIndex((c) => c.slug === slug);
  if (index === -1) notFound();

  const project = caseStudies[index];
  const prev = caseStudies[(index - 1 + caseStudies.length) % caseStudies.length];
  const next = caseStudies[(index + 1) % caseStudies.length];
  const extraImages = project.extraImages ?? [];
  const extraAlts = project.extraImageAlts ?? [];
  const extraAlt = (i: number) => extraAlts[i] ?? `Foto de ${project.client}`;
  // Text on the brand panel adapts to the brand color (the color never changes).
  const panelTextColor = readableTextOn(project.brandColor);
  const services = project.detailServices ?? project.tags.map((tag) => tagLabels[tag]);
  const overlapTestimonial = Boolean(project.testimonial && project.webShot);
  const testimonialCard = project.testimonial && (
    <div className="relative mx-auto max-w-4xl rounded-2xl border border-border bg-card px-8 py-10 text-center shadow-[0_24px_60px_-20px_rgba(0,0,0,0.6)] sm:px-14">
      <div aria-hidden="true" className="mb-4 flex justify-center gap-1 text-primary">
        {Array.from({ length: 5 }).map((_, star) => (
          <Icon key={star} name="star" size={18} filled />
        ))}
      </div>
      <p className="text-lg italic text-text/80">
        &ldquo;{project.testimonial.quote}&rdquo;
      </p>
      <p className="mt-4 text-sm font-semibold">{project.testimonial.author}</p>
    </div>
  );

  return (
    <>
      <JsonLd data={caseStudyJsonLd(project)} />
      <section
        className={`relative overflow-hidden px-6 pt-12 sm:pt-16 ${project.isotipo ? "pb-6" : "pb-16"}`}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(45% 40% at 15% 0%, rgba(0,0,255,0.3) 0%, rgba(0,0,255,0) 70%)",
          }}
        />

        {project.isotipo && (
          <>
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(50% 35% at 100% 68%, rgba(0,0,255,0.35) 0%, rgba(0,0,255,0) 70%)",
              }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-0 aspect-square h-[94%] max-h-[560px] -translate-y-1/2 translate-x-[42%] opacity-20 grayscale"
            >
              {/* Decorative watermark: the client name is in the h1. SVGs are
                  inlined (1-3 KB): no extra request and it is not the LCP
                  image, so the hero text is the LCP. Raster marks (PNG) go
                  through next/image. */}
              {project.isotipo.endsWith(".svg") ? (
                <DecorativeSvg src={project.isotipo} className="absolute inset-0" />
              ) : (
                <Image
                  src={project.isotipo}
                  alt=""
                  fill
                  sizes="(max-width: 639px) 320px, 560px"
                  className="object-contain"
                />
              )}
            </div>
          </>
        )}

        <div className="relative mx-auto max-w-5xl">
          <Enter>
            <Link
              href="/#portafolio"
              className="inline-flex items-center gap-2 text-sm font-medium text-text/60 transition-colors hover:text-text"
            >
              <Icon name="arrow_back" size={18} />
              Volver al portafolio
            </Link>
          </Enter>

          <Enter delay={80}>
            <p className="mt-8 text-xs font-semibold tracking-widest text-primary-on-dark uppercase">
              {project.industry}
            </p>
            <h1 className="mt-3 text-balance font-heading text-4xl leading-[1.05] font-bold uppercase sm:text-5xl md:text-6xl">
              {project.headline}
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-text-secondary">
              {project.description}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {project.tags.map((tag) => (
                <Tag key={tag}>{tag}</Tag>
              ))}
            </div>

            {(project.location || project.website || project.clientSince) && (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text/60">
                {project.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <Icon name="location_on" size={18} className="text-primary-on-dark" />
                    {project.location}
                  </span>
                )}
                {project.clientSince && (
                  <span>Cliente D1SRUPTIVOS desde {project.clientSince}</span>
                )}
                {project.website && (
                  <a
                    href={project.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-primary-on-dark transition-colors hover:text-text"
                  >
                    Visitar sitio real
                    <Icon name="arrow_outward" size={18} />
                    <span className="sr-only">(se abre en una pestaña nueva)</span>
                  </a>
                )}
              </div>
            )}
          </Enter>
        </div>
      </section>

      {/* With an isotipo the hero carries the brand ("isotipo degradado"), so
          the full-logo brand panel is skipped. */}
      {!project.isotipo && (
        <section className="px-6 pb-20">
          <Enter>
            <div
              className="relative mx-auto flex aspect-video max-w-5xl items-center justify-center overflow-hidden rounded-3xl"
              style={{ backgroundColor: project.brandColor }}
            >
              {project.logo ? (
                <Image
                  src={project.logo}
                  alt={`Logo de ${project.client}`}
                  width={280}
                  height={280}
                  unoptimized={project.logo.endsWith(".svg")}
                  className={`h-auto max-h-28 w-auto max-w-[50%] object-contain sm:max-h-36 ${
                    project.brandLogoTreatment === "white"
                      ? "brightness-0 invert"
                      : project.brandLogoTreatment === "black"
                        ? "brightness-0"
                        : ""
                  }`}
                  loading="eager"
                  fetchPriority="high"
                />
              ) : (
                <span
                  className="font-heading text-2xl font-bold uppercase"
                  style={{ color: panelTextColor }}
                >
                  {project.client}
                </span>
              )}
            </div>
          </Enter>
        </section>
      )}

      <section className="relative overflow-x-clip px-6 pt-8 pb-24">
        <div className="relative lg:min-h-[700px]">
          <div className="relative mx-auto max-w-7xl lg:pr-[330px] xl:pr-[460px]">
            {project.stats && (
              <Reveal>
                <div className="mb-16 grid gap-y-8 sm:grid-cols-3 sm:divide-x sm:divide-border">
                  {project.stats.map((stat) => (
                    <StatBadge
                      key={stat.label}
                      value={stat.value}
                      label={stat.label}
                      className="sm:px-6"
                    />
                  ))}
                </div>
              </Reveal>
            )}

            <div className="max-w-[560px]">
              {project.timeline ? (
                <>
                  {/* Keeps the outline h1 > h2 > h3: the timeline stages are h3. */}
                  <h2 className="sr-only">Cómo lo hicimos</h2>
                  <CaseStudyTimeline stages={project.timeline} />
                </>
              ) : (
                <div className="space-y-10">
                  <Reveal>
                    <StoryBlock label="El reto" text={project.challenge} />
                  </Reveal>
                  <Reveal delay={80}>
                    <StoryBlock label="Qué hicimos" text={project.approach} />
                  </Reveal>
                  <Reveal delay={160}>
                    <StoryBlock label="El resultado hoy" text={project.outcome} />
                  </Reveal>
                </div>
              )}
            </div>

            <h2 className="sr-only">Servicios en este proyecto</h2>
            <ul className="sr-only">
              {services.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>

            <div aria-hidden className="mt-16 lg:hidden">
              <ServicesSun title="Servicios en este proyecto" services={services} />
            </div>
          </div>

          <WheelStage>
            <ServicesWheel services={services} />
          </WheelStage>
        </div>

        {(extraImages.some(Boolean) || project.website) && (
          <div className="mx-auto mt-20 max-w-4xl space-y-10">
            {extraImages.some(Boolean) && (
              <div className="flex flex-wrap items-center justify-center gap-10">
                {extraImages.map((src, i) =>
                  src ? (
                    <Reveal key={src} className="w-full sm:w-[calc(50%-1.25rem)]">
                      <ExtraImage src={src} alt={extraAlt(i)} />
                    </Reveal>
                  ) : null,
                )}
              </div>
            )}
            {project.website && (
              <Reveal>
                <WebShot src={project.webShot} client={project.client} />
              </Reveal>
            )}
          </div>
        )}

        {overlapTestimonial && (
          <div className="relative z-10 mx-auto max-w-4xl px-4 sm:px-0">
            <Reveal delay={120} className="-mt-[7.5%] sm:-ml-4 sm:w-[64%] xl:-ml-10">
              {testimonialCard}
            </Reveal>
          </div>
        )}
      </section>

      {project.testimonial && !overlapTestimonial && (
        <section className="relative px-6 py-20">
          <Reveal>{testimonialCard}</Reveal>
        </section>
      )}

      <section className="gradient-closing relative overflow-hidden px-6 py-24">
        <div className="relative mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="text-balance font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">
              ¿Quieres resultados como los de {project.client}?
            </p>
          </Reveal>
          <Reveal delay={100}>
            <Link
              href="/cotizar"
              data-whatsapp-avoid
              className="glow-cta mt-8 inline-flex rounded-full bg-primary px-10 py-4 text-sm font-semibold text-white hover:scale-105"
            >
              Cotiza tu proyecto
            </Link>
          </Reveal>
        </div>
      </section>

      <nav aria-label="Más casos de éxito" className="border-t border-border bg-page px-6 py-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 text-sm">
          <Link
            href={`/portafolio/${prev.slug}`}
            className="flex flex-col text-text/60 transition-colors hover:text-text"
          >
            <span className="text-xs text-text/60 uppercase">Anterior</span>
            {prev.client}
          </Link>
          <Link
            href={`/portafolio/${next.slug}`}
            className="flex flex-col text-right text-text/60 transition-colors hover:text-text"
          >
            <span className="text-xs text-text/60 uppercase">Siguiente</span>
            {next.client}
          </Link>
        </div>
      </nav>

      <ImpulsamosMarquee />
    </>
  );
}

function ExtraImage({ src, alt }: { src: string; alt: string }) {
  return (
    <Image
      src={src}
      alt={alt}
      width={1200}
      height={1200}
      sizes="(max-width: 1280px) 100vw, 600px"
      className="mx-auto h-auto max-h-[420px] w-auto max-w-full"
    />
  );
}

function WebShot({ src, client }: { src?: string; client: string }) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border ${
        src
          ? "border-border bg-page shadow-[0_40px_120px_-40px_rgba(0,0,255,0.45)]"
          : "border-dashed border-text/20"
      }`}
    >
      <div className="flex items-center gap-1.5 border-b border-border px-4 py-3">
        <span className="h-2.5 w-2.5 rounded-full bg-text/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-text/20" />
        <span className="h-2.5 w-2.5 rounded-full bg-text/20" />
      </div>
      {src ? (
        <Image
          src={src}
          alt={`Sitio web de ${client} en computadora y celular`}
          width={1920}
          height={1200}
          sizes="(max-width: 896px) 100vw, 896px"
          quality={90}
          className="block aspect-[16/10] h-auto w-full"
        />
      ) : (
        // TODO(contenido): replace with the real website screenshot for each client.
        <div className="flex aspect-[16/10] items-center justify-center px-6 text-center text-sm font-semibold tracking-widest text-text/40 uppercase">
          Captura de la web
        </div>
      )}
    </div>
  );
}

function StoryBlock({ label, text }: { label: string; text: string }) {
  return (
    <div>
      <div className="mb-3 h-1.5 w-10 rounded-full bg-primary" />
      <h2 className="font-heading text-xl font-bold uppercase tracking-tight">
        {label}
      </h2>
      <p className="mt-3 text-base text-text-secondary">{text}</p>
    </div>
  );
}
