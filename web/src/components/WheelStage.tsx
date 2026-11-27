"use client";

import { useEffect, useState, type ReactNode } from "react";

const SIZE = 900;
const TOP = 80;

/**
 * Places its (SIZE x SIZE) child so its center sits on the right edge of the
 * screen, pinned beside the content. The wheel is scaled to always fit the
 * viewport height so it is never cut off.
 */
export default function WheelStage({ children }: { children: ReactNode }) {
  const [scale, setScale] = useState<number | null>(null);

  useEffect(() => {
    const update = () => {
      const fit = (window.innerHeight - TOP - 24) / SIZE;
      const cap = window.innerWidth >= 1280 ? 1 : 0.72;
      setScale(Math.max(0.45, Math.min(cap, fit)));
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const s = scale ?? 1;

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 -right-6 hidden lg:block"
      style={{ width: (SIZE * s) / 2 }}
    >
      <div
        className={`sticky transition-opacity duration-300 ${scale === null ? "opacity-0" : "opacity-100"}`}
        style={{ top: TOP, height: SIZE * s, width: (SIZE * s) / 2 }}
      >
        <div style={{ width: SIZE, height: SIZE, transform: `scale(${s})`, transformOrigin: "top left" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
