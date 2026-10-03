import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import Reveal from "@/components/Reveal";
import Enter from "@/components/Enter";
import Tag from "@/components/Tag";
import PlaceholderPhoto from "@/components/PlaceholderPhoto";
import StatBadge from "@/components/StatBadge";
import ServiceChip from "@/components/ServiceChip";
import CaseStudyTimeline from "@/components/CaseStudyTimeline";
import ImpulsamosMarquee from "@/components/ImpulsamosMarquee";
import { caseStudies, tagLabels } from "@/lib/data";
import { readableTextOn } from "@/lib/contrast";
import { caseStudyJsonLd, JsonLd } from "@/lib/json-ld";
import { buildPageMetadata, caseStudyDescription, caseStudyTitle } from "@/lib/seo";

interface PageProps {
  params: Promise<{ slug: string }>;
}

// `sizes` for each gallery layout (page padding px-6 = 48px in total).
// Timeline aside: 1 col below lg; from lg, the 0.9fr column of a max-w-6xl
// grid with gap-12 → (min(100vw - 48px, 1152px) - 48px) * 0.9 / 2.2.
const SIZES_TIMELINE_ASIDE =
  "(max-width: 1023px) calc(100vw - 48px), (max-width: 1199px) calc((100vw - 96px) * 0.41), 452px";
const SIZES_STORY_ASIDE = "(max-width: 1023px) calc(100vw - 48px), 420px"; // max-w-5xl, 0.9fr col
const SIZES_MORE_GRID =
  "(max-width: 639px) calc(100vw - 48px), (max-width: 1071px) calc((100vw - 96px) / 3), 310px"; // 3 cols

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
  const photoAlt = project.imageAlt ?? `Foto de ${project.client}`;
  const extraAlt = (i: number) => extraAlts[i] ?? `Foto de ${project.client}`;
  // Text on the brand panel adapts to the brand color (the color never changes).
  const panelTextColor = readableTextOn(project.brandColor);

  return (
    <>
      <JsonLd data={caseStudyJsonLd(project)} />
      <section className="relative overflow-hidden bg-bg-dark px-6 pt-12 pb-16 sm:pt-16">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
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
                  "radial-gradient(50% 45% at 100% 100%, rgba(0,0,255,0.35) 0%, rgba(0,0,255,0) 70%)",
              }}
            />
            <div
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-0 h-[320px] w-[320px] -translate-y-1/2 translate-x-[42%] opacity-20 grayscale sm:h-[420px] sm:w-[420px] lg:h-[520px] lg:w-[520px]"
            >
              {/* Decorative watermark (alt=""): the client name is in the h1.
                  It is the largest above-the-fold image on these pages (the
                  LCP element in Lighthouse), so it loads eagerly; the SVGs
                  are 1-3 KB. */}
              <Image
                src={project.isotipo}
                alt=""
                fill
                sizes="(max-width: 639px) 320px, (max-width: 1023px) 420px, 520px"
                unoptimized
                loading="eager"
                fetchPriority="high"
                className="object-contain"
              />
            </div>
          </>
        )}

        <div className="relative mx-auto max-w-5xl">
          <Enter>
            <Link
              href="/#portafolio"
              className="inline-flex items-center gap-2 text-sm font-medium text-white/60 transition-colors hover:text-white"
            >
              ← Volver al portafolio
            </Link>
          </Enter>

          <Enter delay={80}>
            <p className="mt-8 text-xs font-semibold tracking-widest text-primary-on-dark uppercase">
              {project.industry}
            </p>
            <h1 className="mt-3 text-balance font-heading text-4xl leading-[1.05] font-bold uppercase sm:text-5xl md:text-6xl">
              {project.headline}
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-white/70">
              {project.description}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {project.tags.map((tag) => (
                <Tag key={tag}>{tag}</Tag>
              ))}
            </div>

            {(project.location || project.website || project.clientSince) && (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/60">
                {project.location && (
                  <span className="inline-flex items-center gap-1.5">
                    <LocationPinIcon className="shrink-0 text-primary-on-dark" />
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
                    className="inline-flex items-center gap-1 font-semibold text-primary-on-dark transition-colors hover:text-white"
                  >
                    Visitar sitio real
                    <span aria-hidden>↗</span>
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
        <section className="bg-bg-dark px-6 pb-20">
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

      <section className="relative overflow-hidden bg-bg-light px-6 py-24 text-[#1a1a1a]">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid-invert" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(40% 40% at 90% 10%, rgba(0,0,255,0.1) 0%, rgba(0,0,255,0) 70%)",
          }}
        />

        {project.stats && (
          <Reveal>
            <div className="relative mx-auto mb-16 grid max-w-6xl gap-y-8 sm:grid-cols-3 sm:divide-x sm:divide-[#1a1a1a]/10">
              {project.stats.map((stat) => (
                <StatBadge
                  key={stat.label}
                  value={stat.value}
                  label={stat.label}
                  className="sm:px-8"
                />
              ))}
            </div>
          </Reveal>
        )}

        {project.timeline ? (
          <div className="relative mx-auto grid max-w-6xl gap-12 lg:grid-cols-[1.3fr_0.9fr] lg:items-start">
            <div>
              {/* Keeps the outline h1 > h2 > h3: the timeline stages are h3. */}
              <h2 className="sr-only">Cómo lo hicimos</h2>
              <CaseStudyTimeline stages={project.timeline} />
            </div>

            <div className="space-y-10 lg:sticky lg:top-28">
              {project.image && (
                <Reveal delay={80}>
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#2e2e2e]">
                    <Image
                      src={project.image}
                      alt={photoAlt}
                      fill
                      sizes={SIZES_TIMELINE_ASIDE}
                      className="object-cover"
                    />
                  </div>
                </Reveal>
              )}
              <Reveal delay={160}>
                <PhotoOrPlaceholder
                  src={extraImages[0]}
                  alt={extraAlt(0)}
                  label={`foto real de ${project.client} — 2`}
                  sizes={SIZES_TIMELINE_ASIDE}
                />
              </Reveal>
            </div>
          </div>
        ) : (
          <div className="relative mx-auto grid max-w-5xl gap-12 lg:grid-cols-[1.1fr_0.9fr]">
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

            <div className="space-y-6">
              <Reveal delay={120}>
                {project.image ? (
                  <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#2e2e2e]">
                    <Image
                      src={project.image}
                      alt={photoAlt}
                      fill
                      sizes={SIZES_STORY_ASIDE}
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <PlaceholderPhoto label={`foto real de ${project.client} — 1`} />
                )}
              </Reveal>
              <Reveal delay={200}>
                <PhotoOrPlaceholder
                  src={extraImages[0]}
                  alt={extraAlt(0)}
                  label={`foto real de ${project.client} — 2`}
                  sizes={SIZES_STORY_ASIDE}
                />
              </Reveal>
            </div>
          </div>
        )}
      </section>

      <section className="relative overflow-hidden bg-bg-dark px-6 py-20">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
        <div className="relative mx-auto max-w-5xl">
          <Reveal>
            <h2 className="font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">
              Servicios en este proyecto
            </h2>
          </Reveal>
          <div className="mt-8 flex flex-wrap gap-3">
            {(project.detailServices ?? project.tags.map((tag) => tagLabels[tag])).map(
              (label, i) => (
                <Reveal key={label} delay={(i % 4) * 80}>
                  <ServiceChip label={label} />
                </Reveal>
              )
            )}
          </div>

          <Reveal delay={160} className="mt-14">
            <p className="mb-6 text-sm font-semibold tracking-widest text-white/50 uppercase">
              Más de {project.client}
            </p>
            <div className="grid gap-6 sm:grid-cols-3">
              <PhotoOrPlaceholder
                src={extraImages[1]}
                alt={extraAlt(1)}
                label={`${project.client} — 3`}
                sizes={SIZES_MORE_GRID}
              />
              <PhotoOrPlaceholder
                src={extraImages[2]}
                alt={extraAlt(2)}
                label={`${project.client} — 4`}
                sizes={SIZES_MORE_GRID}
              />
              <PlaceholderPhoto label={`${project.client} — 5`} />
            </div>
          </Reveal>
        </div>
      </section>

      {project.testimonial && (
        <section className="relative overflow-hidden bg-bg-light px-6 py-20 text-[#1a1a1a]">
          <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid-invert" />
          <Reveal>
            <div className="relative mx-auto max-w-2xl rounded-2xl bg-white/70 p-8 text-center">
              <div aria-hidden="true" className="mb-4 flex justify-center gap-1 text-primary">
                {Array.from({ length: 5 }).map((_, star) => (
                  <StarIcon key={star} />
                ))}
              </div>
              <p className="text-lg italic text-[#1a1a1a]/80">
                &ldquo;{project.testimonial.quote}&rdquo;
              </p>
              <p className="mt-4 text-sm font-semibold">{project.testimonial.author}</p>
            </div>
          </Reveal>
        </section>
      )}

      <section className="gradient-closing relative overflow-hidden px-6 py-24">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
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

      <nav aria-label="Más casos de éxito" className="border-t border-white/10 bg-bg-dark px-6 py-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 text-sm">
          <Link
            href={`/portafolio/${prev.slug}`}
            className="flex flex-col text-white/60 transition-colors hover:text-white"
          >
            <span className="text-xs text-white/60 uppercase">Anterior</span>
            {prev.client}
          </Link>
          <Link
            href={`/portafolio/${next.slug}`}
            className="flex flex-col text-right text-white/60 transition-colors hover:text-white"
          >
            <span className="text-xs text-white/60 uppercase">Siguiente</span>
            {next.client}
          </Link>
        </div>
      </nav>

      <ImpulsamosMarquee />
    </>
  );
}

function PhotoOrPlaceholder({
  src,
  alt,
  label,
  sizes,
}: {
  src?: string;
  alt: string;
  label: string;
  /** Rendered width of the slot (see the SIZES_* constants). */
  sizes: string;
}) {
  if (!src) return <PlaceholderPhoto label={label} />;

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#2e2e2e]">
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        className="object-contain"
      />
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
      <p className="mt-3 text-base text-[#1a1a1a]/75">{text}</p>
    </div>
  );
}

function LocationPinIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M20 10.5c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10.5" r="2.6" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.6 7L12 17.3 5.8 20.9l1.6-7L2 9.2l7.1-.6z" />
    </svg>
  );
}
