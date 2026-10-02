import Image from "next/image";
import Link from "next/link";
import { caseStudies } from "@/lib/data";
import MarqueeToggle from "./MarqueeToggle";

const clients = caseStudies.filter((c) => c.logo);

/*
 * Accessibility:
 *  - The logo image is decorative (alt=""): the client name is the link text
 *    (visible for isotipo-only logos, visually hidden otherwise).
 *  - The second copy only exists for the seamless loop: hidden from assistive
 *    tech and out of the tab order, so each client is announced/tabbed once.
 *  - Pauses on hover/focus and with MarqueeToggle; static under reduced motion
 *    (see `.marquee` in globals.css).
 */
export default function ClientMarquee() {
  return (
    <div className="marquee mt-16 w-full">
      <div
        data-analytics-location="client_marquee"
        className="relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]"
      >
        <ul className="flex w-max animate-marquee items-center gap-16">
          {[...clients, ...clients].map((client, i) => {
            const isClone = i >= clients.length;
            return (
              <li
                key={`${client.slug}-${i}`}
                className="shrink-0"
                aria-hidden={isClone || undefined}
                data-marquee-clone={isClone || undefined}
              >
                <Link
                  href={`/portafolio/${client.slug}`}
                  tabIndex={isClone ? -1 : undefined}
                  className="group flex items-center gap-3"
                >
                  <span className="relative block h-7 w-[110px] shrink-0 sm:h-8 sm:w-[130px]">
                    <Image
                      src={client.logo!}
                      alt=""
                      fill
                      sizes="130px"
                      unoptimized={client.logo!.endsWith(".svg")}
                      className="object-contain object-left opacity-50 brightness-0 invert transition-opacity duration-200 group-hover:opacity-0"
                    />
                    {/* Brand-blue hover layer. The mask file is only applied on
                        devices that can hover (see .logo-hover-mask): phones never
                        download the raw logo files just for an effect they can't
                        trigger. */}
                    <span
                      aria-hidden
                      className="logo-hover-mask absolute inset-0 bg-primary opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      style={{
                        ["--logo-mask" as string]: `url(${client.logo})`,
                        WebkitMaskRepeat: "no-repeat",
                        maskRepeat: "no-repeat",
                        WebkitMaskPosition: "left center",
                        maskPosition: "left center",
                        WebkitMaskSize: "contain",
                        maskSize: "contain",
                      }}
                    />
                  </span>

                  {client.logoIsIsotipoOnly ? (
                    <span className="font-heading text-sm font-bold tracking-wide whitespace-nowrap text-white/60 uppercase transition-colors duration-200 group-hover:text-primary-on-dark">
                      {client.client}
                    </span>
                  ) : (
                    <span className="sr-only">{client.client}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <MarqueeToggle />
    </div>
  );
}
