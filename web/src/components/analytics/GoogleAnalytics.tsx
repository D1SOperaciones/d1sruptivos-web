"use client";

import Script from "next/script";
import { useEffect, useRef } from "react";
import { deleteCookies, useConsent } from "@/lib/consent/browser";

declare global {
  interface Window {
    [key: `ga-disable-${string}`]: boolean | undefined;
  }
}

let configuredId: string | null = null;

/**
 * GA4 via gtag.js, only after analytics consent. The `gtag` queue and the
 * Consent Mode defaults already exist (ConsentModeDefault in <head>).
 *
 * Page views: the `config` call sends the first one; App Router navigations
 * are captured by GA4 Enhanced Measurement ("Page changes based on browser
 * history events", on by default). No manual page_view here, to avoid
 * double counting. See docs/analitica-ga4.md.
 */
export default function GoogleAnalytics({ measurementId }: { measurementId: string }) {
  const { stored } = useConsent();
  const granted = stored?.analytics === true;
  const wasGranted = useRef(false);

  useEffect(() => {
    // Hard kill switch: with it set, gtag.js sends nothing at all.
    window[`ga-disable-${measurementId}`] = !granted;
    if (granted) {
      wasGranted.current = true;
      if (configuredId !== measurementId) {
        configuredId = measurementId;
        window.gtag?.("js", new Date());
        window.gtag?.("config", measurementId);
      }
    } else if (wasGranted.current) {
      // Consent withdrawn in this session: drop GA cookies (best effort).
      deleteCookies((name) => name === "_ga" || name.startsWith("_ga_"));
    }
  }, [granted, measurementId]);

  if (!granted) return null;
  return (
    <Script
      id="ga4-gtag"
      src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`}
      strategy="afterInteractive"
    />
  );
}
