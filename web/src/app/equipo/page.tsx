import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Enter from "@/components/Enter";
import Reveal from "@/components/Reveal";
import PlaceholderAvatar from "@/components/PlaceholderAvatar";
import { team } from "@/lib/data";
import { TEAM_PAGE_ENABLED } from "@/lib/features";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Nuestro equipo",
  description:
    "Conoce a las personas detrás de D1SRUPTIVOS, la agencia que impulsa marcas al éxito.",
  path: "/equipo",
});

export default function EquipoPage() {
  // Hidden until the team photos are ready (src/lib/features.ts).
  if (!TEAM_PAGE_ENABLED) notFound();

  return (
    <>
      <section className="relative overflow-hidden px-6 pt-20 pb-16 sm:pt-28">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 40% at 50% 0%, rgba(0,0,255,0.28) 0%, rgba(0,0,255,0) 70%)",
          }}
        />

        <div className="relative mx-auto max-w-3xl text-center">
          <Enter>
            <h1 className="text-balance font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
              Nuestro equipo
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-text/60">
              Las personas que le dan estrategia, creatividad y ejecución a
              cada proyecto D1SRUPTIVOS.
            </p>
          </Enter>
        </div>
      </section>

      <section className="relative overflow-hidden px-6 pb-24">
        <div className="relative mx-auto grid max-w-5xl gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {team.map((member, i) => (
            <Reveal key={member.id} delay={(i % 3) * 90}>
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card">
                <PlaceholderAvatar photo={member.photo} alt={member.name} />
                <div className="p-6">
                  <h2 className="font-heading text-lg font-bold uppercase">
                    {member.name}
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-text-secondary">
                    {member.role}
                  </p>
                  {member.quote && (
                    <p className="mt-3 text-sm italic text-text-tertiary">
                      &ldquo;{member.quote}&rdquo;
                    </p>
                  )}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="gradient-closing relative overflow-hidden px-6 py-24">
        <div className="relative mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="text-balance font-heading text-2xl font-bold uppercase tracking-tight sm:text-3xl">
              ¿Listo para trabajar con nosotros?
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
    </>
  );
}
