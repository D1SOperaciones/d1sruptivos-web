import Image from "next/image";

interface PortfolioMediaProps {
  client: string;
  image?: string;
  logo?: string;
  logoForceWhite?: boolean;
}

// Rendered inside the portfolio card link, whose text (h3) already names the
// client: photo and logo are decorative here (alt=""). The case-study page
// carries the descriptive alts.
export default function PortfolioMedia({
  client,
  image,
  logo,
  logoForceWhite,
}: PortfolioMediaProps) {
  return (
    <div className="relative aspect-[4/5] w-full overflow-hidden rounded-2xl bg-[#2e2e2e]">
      {image ? (
        <Image
          src={image}
          alt=""
          fill
          // Card grid (Portfolio.tsx): 1/2/3 columns in max-w-6xl, minus the
          // section padding (px-6) and the card padding (p-6).
          sizes="(max-width: 639px) calc(100vw - 96px), (max-width: 1023px) calc(50vw - 84px), 320px"
          className="object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center bg-[#2e2e2e] p-6 text-center text-xs text-white/60">
          [PLACEHOLDER: foto real de {client}]
        </div>
      )}

      {image && (
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/5 to-transparent" />
      )}

      <div className="absolute inset-0 flex items-center justify-center p-8">
        {logo ? (
          <Image
            src={logo}
            alt=""
            width={140}
            height={140}
            unoptimized={logo.endsWith(".svg")}
            className={`h-auto max-h-20 w-auto max-w-[60%] object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)] ${
              logoForceWhite ? "brightness-0 invert" : ""
            }`}
          />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/20 bg-black/30 font-heading text-xl font-bold text-white/50">
            {client.charAt(0)}
          </div>
        )}
      </div>
    </div>
  );
}
