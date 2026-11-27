"use client";

import { openConsentPreferences } from "@/lib/consent/browser";

/** Reopens the cookie banner on the preferences view (used in the Footer). */
export default function CookiePreferencesButton({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => openConsentPreferences(e.currentTarget)}
      className={className}
    >
      Preferencias de cookies
    </button>
  );
}
