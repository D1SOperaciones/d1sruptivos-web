import Reveal from "./Reveal";
import { services } from "@/lib/data";

export default function Services() {
  return (
    <section id="servicios" className="relative overflow-hidden bg-bg-dark px-6 py-24">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(40% 40% at 12% 8%, rgba(0,0,255,0.22) 0%, rgba(0,0,255,0) 70%)",
        }}
      />

      <div className="relative mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Servicios
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-center text-lg text-white/60">
            Todo lo que tu marca necesita para pasar de invisible a{" "}
            <span className="text-primary-on-dark">D1SRUPTIVA</span>
          </p>
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service, i) => (
            <Reveal key={service.title} delay={(i % 3) * 90}>
              <div className="group h-full rounded-2xl border border-white/10 bg-[#242424] p-6 transition-colors hover:border-primary/60 hover:bg-[#2a2a2a]">
                <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-primary/20 font-heading text-sm font-bold text-primary-on-dark">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="font-heading text-lg font-bold uppercase">
                  {service.title}
                </h3>
                <p className="mt-2 text-sm text-white/60">{service.description}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
