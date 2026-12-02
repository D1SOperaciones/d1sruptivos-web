"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * The current year, read in the visitor's browser. The footer is prerendered,
 * so a server-side `new Date()` would stay frozen at the build year until the
 * next deploy. The prerendered HTML carries the build year (server snapshot)
 * and React swaps in the real year right after hydration, without a mismatch.
 */
export default function CurrentYear({ buildYear }: { buildYear: number }) {
  const year = useSyncExternalStore(
    noopSubscribe,
    () => new Date().getFullYear(),
    () => buildYear,
  );
  return <>{year}</>;
}
