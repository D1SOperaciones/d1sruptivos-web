import { LEGAL_PENDING_MARKER, type LegalDocument } from "@/lib/legal";

// Shared layout for long-form text pages (privacy notice, terms).
// Server Component: plain anchors for the table of contents, no client JS.

function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T00:00:00Z`));
}

function PendingMarker() {
  return (
    <span className="inline-flex items-center rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
      {LEGAL_PENDING_MARKER}
    </span>
  );
}

function LastUpdated({ date }: { date: string | null }) {
  return (
    <p className="flex flex-wrap items-center gap-2 text-sm text-white/50">
      Última actualización:{" "}
      {date ? <time dateTime={date}>{formatDate(date)}</time> : <PendingMarker />}
    </p>
  );
}

export default function LegalPage({ doc }: { doc: LegalDocument }) {
  const { title, description, lastUpdated, sections } = doc;

  return (
    <>
      <section className="relative overflow-hidden bg-bg-dark px-6 pt-20 pb-12 sm:pt-28">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(50% 40% at 50% 0%, rgba(0,0,255,0.25) 0%, rgba(0,0,255,0) 70%)",
          }}
        />

        <div className="relative mx-auto max-w-5xl">
          <p className="text-xs font-semibold tracking-widest text-primary-on-dark uppercase">
            Legal
          </p>
          <h1 className="mt-3 text-balance font-heading text-4xl font-bold tracking-tight uppercase sm:text-5xl">
            {title}
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-white/60">{description}</p>
          <div className="mt-6">
            <LastUpdated date={lastUpdated} />
          </div>
        </div>
      </section>

      <section className="bg-bg-dark px-6 pb-24">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-14">
          <nav
            aria-label="Índice de secciones"
            className="lg:sticky lg:top-24 lg:self-start"
          >
            <p className="mb-3 text-xs font-semibold tracking-widest text-white/60 uppercase">
              Contenido
            </p>
            <ol className="space-y-2 border-l border-white/10 text-sm">
              {sections.map((section, index) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    className="-ml-px block border-l border-transparent py-0.5 pl-4 text-white/60 transition-colors hover:border-primary hover:text-white"
                  >
                    <span className="mr-2 text-primary-on-dark">{index + 1}.</span>
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="max-w-prose space-y-12">
            {sections.map((section, index) => (
              <section key={section.id} id={section.id} className="scroll-mt-24">
                <h2 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">
                  <span className="mr-2 text-primary-on-dark">{index + 1}.</span>
                  {section.title}
                </h2>

                {section.paragraphs.length > 0 ? (
                  <div className="mt-4 space-y-4 leading-relaxed text-white/75">
                    {section.paragraphs.map((paragraph) => (
                      <p key={paragraph}>{paragraph}</p>
                    ))}
                  </div>
                ) : (
                  <div className="mt-4 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] p-5">
                    <PendingMarker />
                    {section.checklist.length > 0 && (
                      <>
                        <p className="mt-4 text-xs font-semibold tracking-wide text-white/60 uppercase">
                          Contenido a cubrir
                        </p>
                        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-white/60 marker:text-primary-on-dark">
                          {section.checklist.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                )}
              </section>
            ))}

            <div className="border-t border-white/10 pt-6">
              <LastUpdated date={lastUpdated} />
            </div>
          </article>
        </div>
      </section>
    </>
  );
}
