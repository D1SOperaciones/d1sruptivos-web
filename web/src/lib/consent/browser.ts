/**
 * Browser-side single source of truth for cookie consent.
 *
 * Every consumer (banner, Footer button, GA4 loader, Meta Pixel loader,
 * `track()`) reads consent from here. State lives in the first-party cookie
 * (see ./consent.ts for the contract); this module only caches the parsed
 * value and notifies subscribers when it changes.
 *
 * Import only from Client Components or browser-only code.
 */
import { useSyncExternalStore } from "react";
import {
  CONSENT_COOKIE_NAME,
  CONSENT_MAX_AGE_SECONDS,
  parseConsentValue,
  serializeConsentValue,
  toGoogleConsent,
  type ConsentChoice,
  type StoredConsent,
} from "./consent";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export interface ConsentState {
  /** False during SSR and the hydration pass: consent is unknown there. */
  hydrated: boolean;
  /** Valid stored decision, or null when the visitor has not decided yet. */
  stored: StoredConsent | null;
}

const SERVER_STATE: ConsentState = { hydrated: false, stored: null };

type Listener = () => void;
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readRawCookie(): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${CONSENT_COOKIE_NAME}=([^;]*)`));
  return match ? match[1] : null;
}

let cachedRaw: string | null | undefined;
let cachedState: ConsentState = SERVER_STATE;

function getSnapshot(): ConsentState {
  const raw = readRawCookie();
  if (raw !== cachedRaw || !cachedState.hydrated) {
    cachedRaw = raw;
    cachedState = { hydrated: true, stored: parseConsentValue(raw) };
  }
  return cachedState;
}

function getServerSnapshot(): ConsentState {
  return SERVER_STATE;
}

/** Current consent outside React (e.g. inside `track()`). */
export function getConsent(): ConsentState {
  if (typeof document === "undefined") return SERVER_STATE;
  return getSnapshot();
}

/** True only with a stored decision that grants the category. */
export function hasConsent(category: keyof ConsentChoice): boolean {
  return getConsent().stored?.[category] === true;
}

/** React hook: re-renders when the visitor changes their choice. */
export function useConsent(): ConsentState {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * Persists a decision, updates Google Consent Mode and notifies every
 * subscriber (loaders start or stop their vendors in response).
 */
export function saveConsent(choice: ConsentChoice): void {
  const value = serializeConsentValue(choice, Date.now() / 1000);
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${CONSENT_COOKIE_NAME}=${value}; Path=/; Max-Age=${CONSENT_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  window.gtag?.("consent", "update", toGoogleConsent(choice));
  closeConsentBanner();
  emit();
}

/** Best-effort removal of vendor cookies after consent is withdrawn. */
export function deleteCookies(match: (name: string) => boolean): void {
  const names = document.cookie
    .split(";")
    .map((part) => part.split("=")[0]?.trim())
    .filter((name): name is string => !!name && match(name));
  const host = window.location.hostname;
  const parts = host.split(".");
  // Host-only plus every parent domain (e.g. www.d1sruptivos.com, .d1sruptivos.com).
  const domains = [""];
  for (let i = 0; i < parts.length - 1; i++) domains.push(`; Domain=.${parts.slice(i).join(".")}`);
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; Path=/; Max-Age=0${domain}`;
    }
  }
}

// ---------------------------------------------------------------------------
// Banner UI state (open / view), shared by the banner and the Footer button.
// ---------------------------------------------------------------------------

export type ConsentBannerView = "main" | "preferences";

export interface ConsentUiState {
  /** Explicitly opened from "Preferencias de cookies". */
  reopened: boolean;
  /** First-visit banner dismissed with Esc for this page session. */
  dismissed: boolean;
  view: ConsentBannerView;
}

let uiState: ConsentUiState = { reopened: false, dismissed: false, view: "main" };
let returnFocusTo: HTMLElement | null = null;

function setUi(next: Partial<ConsentUiState>): void {
  uiState = { ...uiState, ...next };
  emit();
}

function getUiSnapshot(): ConsentUiState {
  return uiState;
}

const SERVER_UI_STATE: ConsentUiState = uiState;

export function useConsentUi(): ConsentUiState {
  return useSyncExternalStore(subscribe, getUiSnapshot, () => SERVER_UI_STATE);
}

/** Opens the banner on the preferences view (Footer "Preferencias de cookies"). */
export function openConsentPreferences(trigger?: HTMLElement | null): void {
  returnFocusTo = trigger ?? null;
  setUi({ reopened: true, dismissed: false, view: "preferences" });
}

export function setConsentBannerView(view: ConsentBannerView): void {
  setUi({ view });
}

/** Hides the banner without saving (Esc). Nothing is granted. */
export function dismissConsentBanner(): void {
  setUi({ reopened: false, dismissed: true, view: "main" });
}

function closeConsentBanner(): void {
  uiState = { reopened: false, dismissed: false, view: "main" };
}

/** Element that opened the banner, to restore focus when it closes. */
export function takeReturnFocusTarget(): HTMLElement | null {
  const target = returnFocusTo;
  returnFocusTo = null;
  return target;
}
