"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  dismissConsentBanner,
  saveConsent,
  setConsentBannerView,
  takeReturnFocusTarget,
  useConsent,
  useConsentUi,
} from "@/lib/consent/browser";
import {
  ALL_GRANTED_CONSENT,
  CONSENT_PREHYDRATION_ATTR,
  DENIED_CONSENT,
} from "@/lib/consent/consent";

/**
 * Horizontal room (px) kept free at the bottom-right for floating buttons
 * (e.g. WhatsApp). If the banner reaches into it, the banner publishes its
 * occupied height in `--consent-banner-height` on <html> so those buttons
 * can sit above it:
 *
 *   translate: 0 calc(-1 * var(--consent-banner-height, 0px));
 *
 * (a transform, not `bottom`: the value changes after hydration and moving
 * the box with `bottom` would count as a layout shift).
 */
const FLOATING_SAFE_ZONE_PX = 96;
const HEIGHT_VAR = "--consent-banner-height";

/*
 * Copy: short, informative, NOT final legal text.
 * TODO(legal): validar el copy del banner con el abogado junto con el Aviso de privacidad.
 */
export default function ConsentBanner() {
  const { hydrated, stored } = useConsent();
  const ui = useConsentUi();
  // Server render + hydration pass (consent unknown): render the first-visit
  // banner so it is in the HTML and painted with the page, instead of
  // appearing only after the JS loads (it was the LCP element on mobile).
  // Returning visitors: the <head> consent script hides it through
  // CONSENT_PREHYDRATION_ATTR, and hydration then removes it.
  const visible = !hydrated || ui.reopened || (!stored && !ui.dismissed);

  if (!visible) return null;
  return (
    <BannerPanel
      key={ui.reopened ? "reopened" : "first-visit"}
      prehydration={!hydrated}
      reopened={ui.reopened}
      view={ui.view}
      initialAnalytics={stored?.analytics ?? false}
      initialMarketing={stored?.marketing ?? false}
    />
  );
}

function BannerPanel({
  prehydration,
  reopened,
  view,
  initialAnalytics,
  initialMarketing,
}: {
  prehydration: boolean;
  reopened: boolean;
  view: "main" | "preferences";
  initialAnalytics: boolean;
  initialMarketing: boolean;
}) {
  const titleId = useId();
  const descId = useId();
  const rootRef = useRef<HTMLElement>(null);
  const fieldsetRef = useRef<HTMLFieldSetElement>(null);
  const previousView = useRef(view);
  const [analytics, setAnalytics] = useState(initialAnalytics);
  const [marketing, setMarketing] = useState(initialMarketing);

  // Publish the occupied height for floating buttons; reset on unmount.
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const root = document.documentElement;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const overlaps = rect.right > window.innerWidth - FLOATING_SAFE_ZONE_PX;
      const occupied = overlaps ? Math.max(0, Math.ceil(window.innerHeight - rect.top)) : 0;
      root.style.setProperty(HEIGHT_VAR, `${occupied}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
      root.style.setProperty(HEIGHT_VAR, "0px");
    };
  }, []);

  // Opened on purpose (Footer): move focus into the banner. On a first visit
  // the banner is non-modal and does not steal focus.
  useEffect(() => {
    if (reopened) rootRef.current?.focus();
  }, [reopened]);

  // Keep focus inside the banner when switching views (the clicked button
  // disappears): first editable category, or the banner itself.
  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    if (view === "preferences") {
      fieldsetRef.current?.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus();
    } else {
      rootRef.current?.focus();
    }
  }, [view]);

  // Return focus to the opener when the banner closes.
  useEffect(() => {
    return () => {
      const target = takeReturnFocusTarget();
      if (target?.isConnected) target.focus();
    };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    if (view === "preferences" && !reopened) {
      setConsentBannerView("main");
      return;
    }
    // Closes without saving: nothing new is granted.
    dismissConsentBanner();
  }

  const showPreferences = view === "preferences";

  return (
    <section
      ref={rootRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-testid="consent-banner"
      {...(prehydration ? { [CONSENT_PREHYDRATION_ATTR]: "" } : {})}
      className="fixed inset-x-3 bottom-3 z-[60] max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-white/15 bg-bg-dark p-5 text-sm text-white/80 shadow-2xl shadow-black/50 outline-none focus-visible:ring-2 focus-visible:ring-primary sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[min(28rem,calc(100vw-8rem))]"
    >
      <h2 id={titleId} className="font-heading text-base font-bold tracking-wide text-white uppercase">
        {showPreferences ? "Preferencias de cookies" : "Tu privacidad"}
      </h2>
      <p id={descId} className="mt-2 leading-relaxed text-white/70">
        Usamos cookies necesarias para que el sitio funcione. Con tu permiso, también usamos
        cookies de analítica y de marketing para medir y mejorar nuestras campañas. Puedes
        cambiar tu elección cuando quieras.{" "}
        <Link
          href="/aviso-de-privacidad#cookies"
          className="font-semibold text-white underline underline-offset-2 hover:decoration-primary hover:decoration-2"
        >
          Aviso de privacidad
        </Link>
      </p>

      {showPreferences && (
        <fieldset ref={fieldsetRef} className="mt-4 space-y-3">
          <legend className="sr-only">Categorías de cookies</legend>
          <CategoryToggle
            label="Necesarias"
            description="Recuerdan tu elección de cookies y protegen los formularios. Siempre activas."
            checked
            disabled
          />
          <CategoryToggle
            label="Analítica"
            description="Google Analytics: visitas y uso del sitio, de forma agregada."
            checked={analytics}
            onChange={setAnalytics}
          />
          <CategoryToggle
            label="Marketing"
            description="Píxel de Meta: medir campañas en Facebook e Instagram."
            checked={marketing}
            onChange={setMarketing}
          />
        </fieldset>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {showPreferences ? (
          <>
            <BannerButton primary onClick={() => saveConsent({ analytics, marketing })}>
              Guardar preferencias
            </BannerButton>
            <BannerButton onClick={() => saveConsent(ALL_GRANTED_CONSENT)}>Aceptar todo</BannerButton>
            <BannerButton onClick={() => saveConsent(DENIED_CONSENT)}>Solo necesarias</BannerButton>
          </>
        ) : (
          <>
            <BannerButton primary onClick={() => saveConsent(ALL_GRANTED_CONSENT)}>
              Aceptar todo
            </BannerButton>
            <BannerButton primary onClick={() => saveConsent(DENIED_CONSENT)}>
              Solo necesarias
            </BannerButton>
            <BannerButton onClick={() => setConsentBannerView("preferences")}>Configurar</BannerButton>
          </>
        )}
      </div>
    </section>
  );
}

function BannerButton({
  primary = false,
  onClick,
  children,
}: {
  primary?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-11 flex-1 rounded-full px-4 py-2 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
        primary
          ? "bg-primary text-white hover:bg-primary/85"
          : "border border-white/25 text-white hover:border-white/60"
      }`}
    >
      {children}
    </button>
  );
}

function CategoryToggle({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange?: (value: boolean) => void;
}) {
  return (
    <label
      className={`flex items-start gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 ${
        disabled ? "cursor-not-allowed" : "cursor-pointer hover:border-white/25"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange?.(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[#0000ff]"
      />
      <span>
        <span className="block font-semibold text-white">{label}</span>
        <span className="block text-xs text-white/60">{description}</span>
      </span>
    </label>
  );
}
