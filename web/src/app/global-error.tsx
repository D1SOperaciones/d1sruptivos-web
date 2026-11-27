"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { captureClientException } from "@/lib/monitoring/client";
import StatusScreen, {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/StatusScreen";
import { fontVariables } from "@/lib/fonts";
import "./globals.css";

// Replaces the root layout when it fails, so it renders its own <html>/<body>,
// global styles and fonts. `metadata` is not supported here: use <title>.
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // No-op when Sentry is not configured (no NEXT_PUBLIC_SENTRY_DSN).
    captureClientException(error);
    console.error(error);
  }, [error]);

  return (
    <html lang="es" className={`${fontVariables} h-full antialiased`}>
      <body className="min-h-full bg-bg-dark text-white">
        <title>Algo salió mal — D1SRUPTIVOS</title>
        <main>
          <StatusScreen
            code="Ups"
            title="Algo salió mal"
            description="Tuvimos un problema al cargar el sitio. Inténtalo de nuevo en un momento."
            fullHeight
          >
            <button type="button" onClick={() => retry()} className={primaryButtonClass}>
              Reintentar
            </button>
            {/* Plain <a> on purpose: a full reload is safer when the root layout itself failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className={secondaryButtonClass}>
              Volver al inicio
            </a>
          </StatusScreen>
        </main>
      </body>
    </html>
  );
}
