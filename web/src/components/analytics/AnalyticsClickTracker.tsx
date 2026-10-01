"use client";

import { useEffect } from "react";
import { track } from "@/lib/analytics/track";

const CASE_PATH = /^\/portafolio\/([a-z0-9-]+)\/?$/;

/**
 * Where a link lives, for the `location` param: nearest
 * `data-analytics-location`, else footer / header, else the section id.
 */
function locationOf(el: Element): string {
  const explicit = el.closest("[data-analytics-location]")?.getAttribute("data-analytics-location");
  if (explicit) return explicit;
  if (el.closest("footer")) return "footer";
  if (el.closest("header")) return "header";
  const section = el.closest("section[id]");
  if (section) return section.id;
  return window.location.pathname === "/" ? "home" : window.location.pathname;
}

/**
 * One delegated click listener for link-based events, so Server Components
 * (Footer, Portfolio, ClientMarquee, case pages) need no client code:
 *  - tel:     -> click_contact { method: "phone" }
 *  - mailto:  -> click_contact { method: "email" }
 *  - /portafolio/[slug] -> view_case { case_slug }
 *  - [data-analytics-event="click_whatsapp"] -> click_whatsapp (declarative
 *    option for WhatsApp links rendered by Server Components)
 * wa.me links are NOT auto-detected: a component either calls
 * track("click_whatsapp", ...) itself OR carries the data attribute, never
 * both (that would count twice).
 * Renders nothing.
 */
export default function AnalyticsClickTracker() {
  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (!(event.target instanceof Element)) return;

      // Declarative opt-in for elements that do not call track() themselves.
      const declared = event.target.closest('[data-analytics-event="click_whatsapp"]');
      if (declared) {
        track("click_whatsapp", { location: locationOf(declared) });
        return;
      }

      const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      const href = anchor.getAttribute("href") ?? "";

      if (href.startsWith("tel:")) {
        track("click_contact", { method: "phone", location: locationOf(anchor) });
        return;
      }
      if (href.startsWith("mailto:")) {
        track("click_contact", { method: "email", location: locationOf(anchor) });
        return;
      }

      let url: URL;
      try {
        url = new URL(anchor.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      const match = CASE_PATH.exec(url.pathname);
      if (match) track("view_case", { case_slug: match[1], location: locationOf(anchor) });
    }

    // Capture phase: runs before next/link's handler starts the navigation.
    document.addEventListener("click", onClick, { capture: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);

  return null;
}
