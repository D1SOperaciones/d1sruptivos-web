"use client";

import { useState } from "react";

/**
 * Pause/resume control for the client marquee (WCAG 2.2.2 Pause, Stop, Hide).
 * It only flips its own `data-paused`; the CSS in globals.css pauses the
 * animation with `.marquee:has([data-marquee-toggle][data-paused="true"])`,
 * so the marquee itself stays a Server Component. The label states the action
 * (no aria-pressed, so the name and the state never contradict each other).
 */
export default function MarqueeToggle() {
  const [paused, setPaused] = useState(false);

  return (
    <button
      type="button"
      data-marquee-toggle
      data-paused={paused ? "true" : "false"}
      onClick={() => setPaused((v) => !v)}
      className="mx-auto mt-4 flex min-h-11 items-center gap-2 rounded-full px-4 text-xs font-semibold text-white/60 transition-colors hover:text-white"
    >
      <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
      {paused ? "Reanudar animación de logos" : "Pausar animación de logos"}
    </button>
  );
}
