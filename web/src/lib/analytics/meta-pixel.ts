/**
 * Minimal, typed equivalent of Meta's base Pixel snippet (the queue part).
 * The real library (fbevents.js) is loaded by <MetaPixel /> only with
 * MARKETING consent; until it loads, calls are queued in `fbq.queue`.
 *
 * Deliberately NOT included: the <noscript><img src="facebook.com/tr"> pixel
 * (it would fire without consent) and Advanced Matching (no personal data is
 * sent from the browser).
 *
 * Browser-only.
 */

export interface Fbq {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[];
  push: Fbq;
  loaded: boolean;
  version: string;
}

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

export const META_PIXEL_SCRIPT_URL = "https://connect.facebook.net/en_US/fbevents.js";

/** Creates the `fbq` queue if it does not exist yet (no network). */
export function ensureFbq(): Fbq {
  if (window.fbq) return window.fbq;
  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;
  return fbq;
}
