"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import Link from "next/link";
import StatusScreen, {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/StatusScreen";

export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    // TODO: send to an error reporting service once one is configured.
    console.error(error);
  }, [error]);

  return (
    <>
      <title>Algo salió mal — D1SRUPTIVOS</title>
      <StatusScreen
        code="Ups"
        title="Algo salió mal"
        description="Tuvimos un problema al cargar esta sección. Inténtalo de nuevo; si persiste, vuelve al inicio o escríbenos."
      >
        <button type="button" onClick={() => retry()} className={primaryButtonClass}>
          Reintentar
        </button>
        <Link href="/" className={secondaryButtonClass}>
          Volver al inicio
        </Link>
      </StatusScreen>
    </>
  );
}
