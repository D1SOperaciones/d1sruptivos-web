"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import ServiceIcon from "./ServiceIcon";

const SIZE = 900;
const ORBIT = 380;
const HUB = 380;
const INTERVAL_MS = 3000;
const SNAP = "transform 450ms cubic-bezier(0.7, 0, 0.2, 1)";
// Same breakpoint as WheelStage's `lg:block`: below it the wheel is hidden.
const SHOWN_QUERY = "(min-width: 64rem)";
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export default function ServicesWheel({ services }: { services: string[] }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [tick, setTick] = useState(0);
  const count = services.length;
  const step = 360 / count;
  const rotation = 180 + tick * step;
  const active = tick % count;

  // Only spin while it can actually be seen: wide enough for WheelStage to
  // show it, on screen, tab visible and no reduced-motion preference.
  // Otherwise the interval would re-render every 3 s for nothing (phones,
  // tablets, scrolled away, background tab).
  useEffect(() => {
    const root = rootRef.current;
    if (count < 2 || !root) return;

    const shown = window.matchMedia(SHOWN_QUERY);
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY);
    let onScreen = false;
    let id: ReturnType<typeof setInterval> | undefined;

    const sync = () => {
      const run = shown.matches && !reduced.matches && onScreen && !document.hidden;
      if (run && id === undefined) {
        id = setInterval(() => setTick((t) => t + 1), INTERVAL_MS);
      } else if (!run && id !== undefined) {
        clearInterval(id);
        id = undefined;
      }
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    observer.observe(root);
    shown.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      observer.disconnect();
      shown.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      if (id !== undefined) clearInterval(id);
    };
  }, [count]);

  return (
    <>
      <div ref={rootRef} aria-hidden className="relative" style={{ width: SIZE, height: SIZE }}>
        <div
          className="absolute inset-0"
          style={{ transform: `rotate(${rotation}deg)`, transition: SNAP }}
        >
          <span
            className="absolute top-1/2 left-1/2 rounded-full border border-primary"
            style={{ width: ORBIT * 2, height: ORBIT * 2, transform: "translate(-50%, -50%)" }}
          />
          {services.map((label, i) => {
            const angle = -i * step;
            const isActive = i === active;
            return (
              <div key={label}>
                <span
                  className="absolute top-1/2 left-1/2 h-0.5 bg-primary"
                  style={{
                    width: ORBIT,
                    marginTop: -1,
                    transformOrigin: "0 50%",
                    transform: `rotate(${angle}deg)`,
                  }}
                />
                <div
                  className="absolute top-1/2 left-1/2 h-0 w-0"
                  style={{ transform: `rotate(${angle}deg) translateX(${ORBIT}px) rotate(${-angle}deg)` }}
                >
                  <div
                    className="h-0 w-0"
                    style={{ transform: `rotate(${-rotation}deg)`, transition: SNAP }}
                  >
                    <div
                      className={`absolute top-0 right-[-20px] flex w-max max-w-[300px] -translate-y-1/2 items-center gap-3 rounded-full bg-primary py-2.5 pr-6 pl-2.5 text-left transition-[filter,scale] duration-300 ${
                        isActive ? "scale-110 blur-0" : "scale-90 blur-[3px]"
                      }`}
                      style={{ transformOrigin: "100% 50%" }}
                    >
                      <ServiceIcon label={label} tone="inverse" />
                      <span className="text-base leading-snug font-semibold text-white">{label}</span>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div
          className="absolute top-1/2 left-1/2 rounded-full bg-primary"
          style={{ width: HUB, height: HUB, transform: "translate(-50%, -50%)" }}
        >
          <span aria-hidden className="pointer-events-none absolute -inset-4 rounded-full border border-primary" />
          <div className="absolute inset-0 flex items-center justify-center">
            <Image
              src="/cerebro-blanco.svg"
              alt=""
              width={580}
              height={490}
              unoptimized
              className="h-auto w-[230px]"
            />
          </div>
        </div>
      </div>
    </>
  );
}
