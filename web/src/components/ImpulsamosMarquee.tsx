import Image from "next/image";

const items = Array.from({ length: 6 });

export default function ImpulsamosMarquee() {
  return (
    <div className="relative w-full overflow-hidden bg-primary py-5">
      <div className="flex w-max animate-marquee items-center gap-10">
        {[...items, ...items].map((_, i) => (
          <div key={i} className="flex shrink-0 items-center gap-10">
            <span className="font-heading text-lg font-bold tracking-wide whitespace-nowrap text-white uppercase sm:text-xl">
              Expertos en llevarte al éxito
            </span>
            <span className="relative block h-6 w-6 shrink-0 sm:h-7 sm:w-7">
              <Image
                src="/cerebro-blanco.svg"
                alt=""
                fill
                unoptimized
                className="object-contain"
              />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
