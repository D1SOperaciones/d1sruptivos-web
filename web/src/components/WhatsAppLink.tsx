"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { track } from "@/lib/analytics/track";

/**
 * Elements marked with this attribute (main CTAs: Hero, CtaFinal, /cotizar
 * submit) must never be covered by the floating button. When one of them is
 * under the button, the button fades out until it scrolls away.
 */
const WHATSAPP_AVOID_ATTR = "data-whatsapp-avoid";

/** Extra clearance (px) around the button when checking for overlap. */
const OVERLAP_MARGIN = 8;

const CASE_PATH = /^\/portafolio\/([^/]+)\/?$/;

interface WhatsAppLinkProps {
  defaultHref: string;
  /** Case-specific wa.me links keyed by case study slug. */
  caseHrefs: Record<string, string>;
  children: ReactNode;
}

export default function WhatsAppLink({ defaultHref, caseHrefs, children }: WhatsAppLinkProps) {
  const pathname = usePathname();
  const ref = useRef<HTMLAnchorElement>(null);
  const [covering, setCovering] = useState(false);
  // a11y: never hide the button while it has focus (no invisible focused
  // element / focus dropped to <body>). While hidden it is visibility:hidden,
  // so it is also out of the tab order: no orphan tab stop.
  const [focused, setFocused] = useState(false);
  const hidden = covering && !focused;

  const slug = CASE_PATH.exec(pathname)?.[1];
  const href = (slug && caseHrefs[slug]) || defaultHref;

  useEffect(() => {
    let frame = 0;

    const check = () => {
      frame = 0;
      const button = ref.current;
      if (!button) return;
      const b = button.getBoundingClientRect();
      const targets = document.querySelectorAll<HTMLElement>(`[${WHATSAPP_AVOID_ATTR}]`);
      let overlaps = false;
      for (const target of targets) {
        const t = target.getBoundingClientRect();
        if (t.width === 0 && t.height === 0) continue;
        if (
          t.left < b.right + OVERLAP_MARGIN &&
          t.right > b.left - OVERLAP_MARGIN &&
          t.top < b.bottom + OVERLAP_MARGIN &&
          t.bottom > b.top - OVERLAP_MARGIN
        ) {
          overlaps = true;
          break;
        }
      }
      setCovering(overlaps);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };

    schedule();
    // Reveal animations move CTAs for ~700 ms after mount: re-check once settled.
    const settle = window.setTimeout(schedule, 800);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(settle);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [pathname]);

  const handleClick = () => {
    track("click_whatsapp", { location: "floating_button" });
  };

  return (
    <a
      ref={ref}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Escríbenos por WhatsApp"
      data-testid="whatsapp-button"
      data-covering={hidden ? "true" : undefined}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onClick={handleClick}
      style={{
        bottom: "calc(1rem + env(safe-area-inset-bottom))",
        right: "calc(1rem + env(safe-area-inset-right))",
        // Lifted above the consent banner with `translate` (a transform), not
        // `bottom`: the banner height is only known after hydration, and
        // moving a box with `bottom` counts as a layout shift (CLS).
        translate: "0 calc(-1 * var(--consent-banner-height, 0px))",
      }}
      className={`fixed z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] ring-1 ring-white/25 transition-[opacity,visibility,transform] duration-200 hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white motion-reduce:transition-none motion-reduce:hover:scale-100 ${
        hidden ? "invisible opacity-0" : "visible opacity-100"
      }`}
    >
      {children}
    </a>
  );
}
