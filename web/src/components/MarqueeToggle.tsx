"use client";

import { useState } from "react";

interface MarqueeToggleProps {
  /** What is moving, used in the accessible name ("Pausar animación de …"). */
  subject?: string;
  /** Icon-only button: the label stays available to assistive tech only. */
  compact?: boolean;
  className?: string;
}

/**
 * Pause/resume control for a `.marquee` (WCAG 2.2.2 Pause, Stop, Hide).
 * It only flips its own `data-paused`; the CSS in globals.css pauses the
 * animation with `.marquee:has([data-marquee-toggle][data-paused="true"])`,
 * so the marquee itself stays a Server Component. The label states the action
 * (no aria-pressed, so the name and the state never contradict each other).
 */
export default function MarqueeToggle({
  subject = "logos",
  compact = false,
  className = "mx-auto mt-4 text-white/60 hover:text-white",
}: MarqueeToggleProps) {
  const [paused, setPaused] = useState(false);
  const label = paused
    ? `Reanudar animación de ${subject}`
    : `Pausar animación de ${subject}`;

  return (
    <button
      type="button"
      data-marquee-toggle
      data-paused={paused ? "true" : "false"}
      onClick={() => setPaused((v) => !v)}
      className={`flex min-h-11 items-center gap-2 rounded-full text-xs font-semibold transition-colors ${
        compact ? "min-w-11 justify-center" : "px-4"
      } ${className}`}
    >
      <span aria-hidden="true">{paused ? "▶" : "❚❚"}</span>
      {compact ? <span className="sr-only">{label}</span> : label}
    </button>
  );
}
