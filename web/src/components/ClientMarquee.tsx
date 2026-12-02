import Image from "next/image";
import Link from "next/link";
import { caseStudies } from "@/lib/data";
import MarqueeToggle from "./MarqueeToggle";

// Brands with an isotipo show only the icon; the rest show their logo.
const clients = caseStudies
  .flatMap((c) => {
    const mark = c.cardLogo ?? c.logo;
    return mark ? [{ ...c, mark }] : [];
  });

/*
 * Accessibility:
 *  - The logo image is decorative (alt=""): the client name is the link text
 *    (visible for isotipo-only logos, visually hidden otherwise).
 *  - The second copy only exists for the seamless loop: hidden from assistive
 *    tech and out of the tab order, so each client is announced/tabbed once.
 *  - Keeps moving on hover; pauses on keyboard focus and with MarqueeToggle; static under reduced motion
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
                  <span
                    className={`relative block shrink-0 ${
                      client.cardLogo ? "h-10 sm:h-11" : "h-7 sm:h-8"
                    }`}
                  >
                    <Image
                      src={client.mark}
                      alt=""
                      width={200}
                      height={50}
                      unoptimized={client.mark.endsWith(".svg")}
                      className="h-full w-auto opacity-50 brightness-0 invert transition-opacity duration-200 group-hover:opacity-0"
                    />
                    {/* Brand-blue hover layer. The mask file is only applied on
                        devices that can hover (see .logo-hover-mask): phones never
                        download the raw logo files just for an effect they can't
                        trigger. */}
                    <span
                      aria-hidden
                      className="logo-hover-mask absolute inset-0 bg-primary opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                      style={{
                        ["--logo-mask" as string]: `url(${client.mark})`,
                        WebkitMaskRepeat: "no-repeat",
                        maskRepeat: "no-repeat",
                        WebkitMaskPosition: "center",
                        maskPosition: "center",
                        WebkitMaskSize: "contain",
                        maskSize: "contain",
                      }}
                    />
                  </span>

                  {client.logoIsIsotipoOnly ? (
                    <span className="font-heading text-sm font-bold tracking-wide whitespace-nowrap text-text/60 uppercase transition-colors duration-200 group-hover:text-text">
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
