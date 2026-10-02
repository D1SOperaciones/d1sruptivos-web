import type { Metadata } from "next";
import Link from "next/link";
import Reveal from "@/components/Reveal";
import PlaceholderAvatar from "@/components/PlaceholderAvatar";
import { team } from "@/lib/data";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Nuestro equipo",
  description:
    "Conoce a las personas detrás de D1SRUPTIVOS, la agencia que impulsa marcas al éxito.",
  path: "/equipo",
});

export default function EquipoPage() {
  return (
    <>
      <section className="relative overflow-hidden bg-bg-dark px-6 pt-20 pb-16 sm:pt-28">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 40% at 50% 0%, rgba(0,0,255,0.28) 0%, rgba(0,0,255,0) 70%)",
          }}
        />

        <div className="relative mx-auto max-w-3xl text-center">
          <Reveal>
            <h1 className="text-balance font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
              Nuestro equipo
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-white/60">
              Las personas que le dan estrategia, creatividad y ejecución a
              cada proyecto D1SRUPTIVOS.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="relative overflow-hidden bg-bg-dark px-6 pb-24">
        <div className="relative mx-auto grid max-w-5xl gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {team.map((member, i) => (
            <Reveal key={member.id} delay={(i % 3) * 90}>
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#242424]">
                <PlaceholderAvatar photo={member.photo} alt={member.name} />
                <div className="p-6">
                  <h2 className="font-heading text-lg font-bold uppercase">
                    {member.name}
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-primary-on-dark">
                    {member.role}
                  </p>
                  <p className="mt-3 text-sm text-white/70">{member.bio}</p>
                  {member.quote && (
                    <p className="mt-3 text-sm italic text-white/50">
                      &ldquo;{member.quote}&rdquo;
                    </p>
                  )}
                  {member.social && (
                    <p className="mt-3 text-xs text-white/60">{member.social}</p>
                  )}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="gradient-closing relative overflow-hidden px-6 py-24">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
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
