import Image from "next/image";
import Link from "next/link";
import { caseStudies } from "@/lib/data";

const clients = caseStudies.filter((c) => c.logo);

export default function ClientMarquee() {
  return (
    <div
      data-analytics-location="client_marquee"
      className="relative mt-16 w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]"
    >
      <div className="flex w-max animate-marquee items-center gap-16">
        {[...clients, ...clients].map((client, i) => (
          <Link
            key={`${client.slug}-${i}`}
            href={`/portafolio/${client.slug}`}
            className="group flex shrink-0 items-center gap-3"
          >
            <span className="relative block h-7 w-[110px] shrink-0 sm:h-8 sm:w-[130px]">
              <Image
                src={client.logo!}
                alt={client.client}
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

            {client.logoIsIsotipoOnly && (
              <span className="font-heading text-sm font-bold tracking-wide whitespace-nowrap text-white/50 uppercase transition-colors duration-200 group-hover:text-primary">
                {client.client}
              </span>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
