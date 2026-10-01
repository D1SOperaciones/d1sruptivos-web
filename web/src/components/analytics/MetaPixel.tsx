"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { deleteCookies, useConsent } from "@/lib/consent/browser";
import { ensureFbq, META_PIXEL_SCRIPT_URL } from "@/lib/analytics/meta-pixel";

let initializedId: string | null = null;
let lastPageViewPath: string | null = null;

/**
 * Meta Pixel, only with MARKETING consent.
 *  - PageView on the first load and on every App Router navigation.
 *  - `Lead` is sent by track("generate_lead", ..., { eventId }) with the
 *    same id the server uses for the Conversions API (deduplication).
 *  - Consent withdrawn -> fbq('consent', 'revoke') and _fbp/_fbc removed.
 * See docs/meta-pixel-capi.md.
 */
export default function MetaPixel({ pixelId }: { pixelId: string }) {
  const { stored } = useConsent();
  const granted = stored?.marketing === true;
  const pathname = usePathname();
  const wasGranted = useRef(false);

  useEffect(() => {
    if (granted) {
      wasGranted.current = true;
      const fbq = ensureFbq();
      fbq("consent", "grant");
      if (initializedId !== pixelId) {
        initializedId = pixelId;
        // No automatic button/form scraping: only the events we send.
        fbq("set", "autoConfig", false, pixelId);
        fbq("init", pixelId);
      }
    } else if (wasGranted.current) {
      window.fbq?.("consent", "revoke");
      lastPageViewPath = null;
      deleteCookies((name) => name === "_fbp" || name === "_fbc");
    }
  }, [granted, pixelId]);

  useEffect(() => {
    if (!granted || lastPageViewPath === pathname) return;
    lastPageViewPath = pathname;
    window.fbq?.("track", "PageView");
  }, [granted, pathname]);

  if (!granted) return null;
  return <Script id="meta-pixel" src={META_PIXEL_SCRIPT_URL} strategy="afterInteractive" />;
}
