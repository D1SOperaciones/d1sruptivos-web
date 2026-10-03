"use client";

import { useEffect } from "react";
import { captureFirstTouch } from "./attribution";

/**
 * Captures the first-touch attribution (UTMs, click ids, landing page,
 * external referrer) on the FIRST page of the visit, into sessionStorage.
 * Renders nothing, sets no cookies, sends nothing by itself.
 *
 * Mount once in the root layout (owned by another agent; tech-lead adds it):
 *   import AttributionTracker from "@/app/cotizar/AttributionTracker";
 *   ...<AttributionTracker />  inside <body>
 * Without it, QuoteForm still captures on /cotizar itself (loses UTMs of a
 * landing page that is not /cotizar).
 */
export default function AttributionTracker() {
  useEffect(() => {
    captureFirstTouch();
  }, []);
  return null;
}
