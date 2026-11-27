"use client";

import { useEffect } from "react";
import { captureFirstTouch } from "./attribution";

/**
 * Captures the first-touch attribution (UTMs, click ids, landing page,
 * external referrer) on the FIRST page of the visit, into sessionStorage.
 * Renders nothing, sets no cookies, sends nothing by itself.
 *
 * Mounted once in the root layout (src/app/layout.tsx); QuoteForm also
 * captures on /cotizar itself as a backup.
 */
export default function AttributionTracker() {
  useEffect(() => {
    captureFirstTouch();
  }, []);
  return null;
}
