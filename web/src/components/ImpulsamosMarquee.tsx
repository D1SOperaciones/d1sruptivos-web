import Image from "next/image";
import MarqueeToggle from "./MarqueeToggle";

const TAGLINE = "Expertos en llevarte al éxito";
const items = Array.from({ length: 6 });

/*
 * Accessibility (same pattern as ClientMarquee, see `.marquee` in globals.css):
 *  - Only the first tagline is exposed to assistive tech; every repetition
 *    exists for the visual loop, so it is aria-hidden and marked as a clone.
 *  - The brain icon is decorative (alt="").
 *  - Keeps moving on hover; pauses with the pause button (WCAG 2.2.2). With reduced
 *    motion it does not move: clones and the button are hidden and the single
 *    tagline is centered.
 *  - White on #0000ff is 8.6:1.
 */
export default function ImpulsamosMarquee() {
  return (
    <div className="marquee relative flex w-full items-center overflow-hidden bg-primary">
      <div className="min-w-0 flex-1 overflow-hidden py-5">
        <div className="flex w-max animate-marquee items-center gap-10">
          {[...items, ...items].map((_, i) => {
            const isClone = i > 0;
            return (
              <div
                key={i}
                className="flex shrink-0 items-center gap-10"
                aria-hidden={isClone || undefined}
                data-marquee-clone={isClone || undefined}
              >
                <span className="font-heading text-lg font-bold tracking-wide whitespace-nowrap text-white uppercase sm:text-xl">
                  {TAGLINE}
                </span>
                <span className="relative block h-6 w-6 shrink-0 sm:h-7 sm:w-7">
                  <Image
                    src="/cerebro-blanco.svg"
                    alt=""
                    fill
                    sizes="28px"
                    unoptimized
                    className="object-contain"
                  />
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <MarqueeToggle
        subject="banner"
        compact
        className="mr-2 shrink-0 bg-primary text-white hover:bg-white/15 sm:mr-4"
      />
    </div>
  );
}
