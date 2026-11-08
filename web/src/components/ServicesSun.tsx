import Reveal from "./Reveal";
import ServiceIcon from "./ServiceIcon";

const CENTER = 50;
const RADIUS_X = 33;
const RADIUS_Y = 36;
const CIRCLE_RX = 17;
const CIRCLE_RY = 21;

function positions(count: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((-90 + ((i + 0.5) * 360) / count + (count === 1 ? -90 : 0)) * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      cos,
      x: CENTER + RADIUS_X * cos,
      y: CENTER + RADIUS_Y * sin,
      startX: CENTER + CIRCLE_RX * cos,
      startY: CENTER + CIRCLE_RY * sin,
    };
  });
}

export default function ServicesSun({ title, services }: { title: string; services: string[] }) {
  const points = positions(services.length);

  return (
    <>
      <div className="relative mx-auto hidden aspect-[5/4] w-full max-w-[680px] md:block">
        <svg
          aria-hidden
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full"
        >
          {points.map((p, i) => (
            <line
              key={i}
              x1={p.startX}
              y1={p.startY}
              x2={p.x}
              y2={p.y}
              stroke="#0000ff"
              strokeWidth="2"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>

        <div className="absolute top-1/2 left-1/2 flex aspect-square w-[34%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary p-6 text-center">
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-3 rounded-full border border-primary"
          />
          <div className="text-balance font-heading text-xl leading-tight font-bold text-white uppercase lg:text-2xl">
            {title}
          </div>
        </div>

        {services.map((label, i) => {
          const p = points[i];
          const right = p.cos >= 0;
          return (
            <div
              key={label}
              className="absolute"
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                transform: right ? "translate(-16px, -50%)" : "translate(calc(-100% + 16px), -50%)",
              }}
            >
              <Reveal delay={i * 70}>
                <div
                  className={`flex w-max max-w-[170px] items-center gap-3 ${
                    right ? "" : "flex-row-reverse text-right"
                  }`}
                >
                  <ServiceIcon label={label} />
                  <span className="text-sm leading-snug font-semibold text-text/90">{label}</span>
                </div>
              </Reveal>
            </div>
          );
        })}
      </div>

      <div className="md:hidden">
        <div className="relative mx-auto flex aspect-square w-44 items-center justify-center rounded-full bg-primary p-5 text-center">
          <span
            aria-hidden
            className="pointer-events-none absolute -inset-2 rounded-full border border-primary"
          />
          <div className="text-balance font-heading text-base leading-tight font-bold text-white uppercase">
            {title}
          </div>
        </div>
        <ul className="mx-auto mt-8 grid max-w-sm gap-4">
          {services.map((label) => (
            <li key={label} className="flex items-center gap-3">
              <ServiceIcon label={label} />
              <span className="text-sm font-semibold text-text/90">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
