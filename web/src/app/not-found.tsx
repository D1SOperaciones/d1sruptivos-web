import type { Metadata } from "next";
import Link from "next/link";
import StatusScreen, {
  primaryButtonClass,
  secondaryButtonClass,
} from "@/components/StatusScreen";

export const metadata: Metadata = {
  title: "Página no encontrada — D1SRUPTIVOS",
  description: "La página que buscas no existe o cambió de lugar.",
  // No `robots` here: Next.js injects <meta name="robots" content="noindex">
  // on every 404 response; declaring it again would duplicate the tag.
};

export default function NotFound() {
  return (
    <StatusScreen
      code="404"
      title="Esta página se salió del plan"
      description="La página que buscas no existe o cambió de lugar. Pero tu marca sí tiene camino: te impulsamos al éxito desde aquí."
    >
      <Link href="/" className={secondaryButtonClass}>
        Volver al inicio
      </Link>
      <Link href="/cotizar" className={primaryButtonClass}>
        Cotiza tu proyecto
        <span className="ml-1 inline-block transition-transform group-hover:translate-x-1">
          →
        </span>
      </Link>
    </StatusScreen>
  );
}
