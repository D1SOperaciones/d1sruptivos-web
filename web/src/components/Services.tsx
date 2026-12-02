import Reveal from "./Reveal";
import ServiceIcon from "./ServiceIcon";
import { services } from "@/lib/data";

const spans = [
  "lg:col-span-3",
  "lg:col-span-3",
  "lg:col-span-2",
  "lg:col-span-2",
  "lg:col-span-2",
  "lg:col-span-3",
  "sm:max-lg:col-span-2 lg:col-span-3",
];

export default function Services() {
  return (
    <section id="servicios" className="relative px-6 py-24">
      <div className="relative mx-auto max-w-6xl">
        <Reveal>
          <h2 className="text-center font-heading text-4xl font-bold uppercase tracking-tight sm:text-5xl md:text-6xl">
            Servicios
          </h2>
          <p className="mx-auto mt-6 max-w-xl text-center text-lg text-text/60">
            Todo lo que tu marca necesita para pasar de invisible a{" "}
            <span className="highlight font-semibold">D1SRUPTIVA</span>
          </p>
        </Reveal>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-6">
          {services.map((service, i) => (
            <Reveal key={service.title} delay={(i % 3) * 90} className={spans[i]}>
              <div className="group relative h-full overflow-hidden rounded-2xl border border-border bg-card p-7 transition-colors hover:border-primary">
                <div
                  aria-hidden
                  className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                  style={{
                    background:
                      "radial-gradient(closest-side, rgba(0,0,255,0.45) 0%, rgba(0,0,255,0) 100%)",
                  }}
                />
                <div className="relative">
                  <ServiceIcon label={service.title} size="lg" />
                  <h3 className="mt-6 font-heading text-lg font-bold uppercase lg:text-xl">
                    {service.title}
                  </h3>
                  <p className="mt-3 max-w-md text-sm text-text/65">{service.description}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
