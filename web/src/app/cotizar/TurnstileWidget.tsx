"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";

/**
 * Cloudflare Turnstile widget (explicit rendering). Lives under /cotizar so
 * the third-party script only loads on this route.
 * Docs: https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/
 */

interface TurnstileRenderOptions {
  sitekey: string;
  action?: string;
  theme?: "light" | "dark" | "auto";
  language?: string;
  size?: "normal" | "flexible" | "compact";
  callback?: (token: string) => void;
  "expired-callback"?: () => void;
  "error-callback"?: (code: string) => boolean | void;
  "timeout-callback"?: () => void;
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileRenderOptions): string | undefined;
  reset(widgetId?: string): void;
  remove(widgetId?: string): void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export default function TurnstileWidget({
  siteKey,
  action,
  resetSignal,
  onToken,
  onError,
}: {
  siteKey: string;
  action: string;
  /** Increment to request a fresh token (tokens are single-use). */
  resetSignal: number;
  onToken: (token: string | null) => void;
  onError: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  // Latest callbacks without re-rendering the widget.
  const onTokenRef = useRef(onToken);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onTokenRef.current = onToken;
    onErrorRef.current = onError;
  }, [onToken, onError]);

  function renderWidget() {
    const api = window.turnstile;
    const el = containerRef.current;
    if (!api || !el || widgetIdRef.current) return;
    widgetIdRef.current =
      api.render(el, {
        sitekey: siteKey,
        action,
        theme: "dark",
        language: "es",
        size: "flexible",
        callback: (token) => onTokenRef.current(token),
        "expired-callback": () => onTokenRef.current(null),
        "timeout-callback": () => onTokenRef.current(null),
        "error-callback": () => {
          onTokenRef.current(null);
          onErrorRef.current();
          return true;
        },
      }) ?? null;
  }

  // Script already loaded (client-side navigation back to /cotizar).
  useEffect(() => {
    renderWidget();
    return () => {
      if (widgetIdRef.current) window.turnstile?.remove(widgetIdRef.current);
      widgetIdRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey, action]);

  useEffect(() => {
    if (resetSignal === 0 || !widgetIdRef.current) return;
    onTokenRef.current(null);
    window.turnstile?.reset(widgetIdRef.current);
  }, [resetSignal]);

  return (
    <>
      {/* lazyOnload: with afterInteractive the App Router also emits a
          <link rel="preload"> in the HTML, so ~150 KB of Cloudflare
          script/iframe competed with the page's own CSS, fonts and JS on
          the critical path. The visitor needs several seconds to fill the
          form; the token is ready long before submit (and the form already
          handles the "pending" state). The container keeps its 65 px. */}
      <Script src={SCRIPT_SRC} strategy="lazyOnload" onReady={renderWidget} onError={onError} />
      <div ref={containerRef} className="min-h-[65px]" />
    </>
  );
}
