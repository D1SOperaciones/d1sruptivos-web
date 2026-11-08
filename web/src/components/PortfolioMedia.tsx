import Image from "next/image";

interface PortfolioMediaProps {
  client: string;
  image?: string;
  logo?: string;
  color: string;
  ink: string;
  originalOnHover?: boolean;
}

function logoMask(src: string) {
  const url = `url(${src})`;
  return {
    WebkitMaskImage: url,
    maskImage: url,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    WebkitMaskSize: "contain",
    maskSize: "contain",
  } as const;
}

// Rendered inside the portfolio card link, whose text (h3) already names the
// client: photo and logo are decorative here (alt=""). The case-study page
// carries the descriptive alts.
export default function PortfolioMedia({
  client,
  image,
  logo,
  color,
  ink,
  originalOnHover,
}: PortfolioMediaProps) {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-card-image">
      {image && (
        <Image
          src={image}
          alt=""
          fill
          // Card grid (Portfolio.tsx): 1/2/3 columns in max-w-6xl, minus the
          // section padding (px-6) and the card padding (p-6).
          sizes="(max-width: 639px) calc(100vw - 96px), (max-width: 1023px) calc(50vw - 84px), 320px"
          className="object-cover"
        />
      )}

      <div className="absolute inset-0 bg-black/70" />

      <div
        aria-hidden
        className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ backgroundColor: color }}
      />

      <div className="absolute inset-0 flex items-center justify-center p-8">
        {logo ? (
          <div aria-hidden className="relative h-[46%] w-[70%]">
            <div
              className={`absolute inset-0 bg-white transition-opacity duration-300 ${
                originalOnHover ? "group-hover:opacity-0" : ""
              }`}
              style={logoMask(logo)}
            />
            {originalOnHover ? (
              <div className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                <Image
                  src={logo}
                  alt=""
                  fill
                  unoptimized={logo.endsWith(".svg")}
                  sizes="220px"
                  className="object-contain"
                />
              </div>
            ) : (
              <div
                className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                style={{ ...logoMask(logo), backgroundColor: ink }}
              />
            )}
          </div>
        ) : (
          <span className="font-heading text-2xl font-bold text-white uppercase">{client}</span>
        )}
      </div>
    </div>
  );
}
