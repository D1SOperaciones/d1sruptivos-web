import Image from "next/image";

// Presentational shell shared by not-found, error and global-error.
// No hooks or browser APIs: usable from Server and Client Components alike.
interface StatusScreenProps {
  code: string;
  title: string;
  description: string;
  children?: React.ReactNode;
  /** Use a full-viewport height (global-error has no Nav/Footer around it). */
  fullHeight?: boolean;
}

export default function StatusScreen({
  code,
  title,
  description,
  children,
  fullHeight = false,
}: StatusScreenProps) {
  return (
    <section
      className={`relative flex items-center overflow-hidden bg-bg-dark px-6 py-24 sm:py-32 ${
        fullHeight ? "min-h-screen" : "min-h-[70vh]"
      }`}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(55% 45% at 50% 0%, rgba(0,0,255,0.35) 0%, rgba(0,0,255,0) 70%)",
        }}
      />
      <Image
        aria-hidden
        src="/cerebro-blanco.svg"
        alt=""
        width={900}
        height={760}
        className="pointer-events-none absolute top-1/2 left-1/2 w-[140%] max-w-none -translate-x-1/2 -translate-y-1/2 opacity-[0.04] select-none sm:w-[60%]"
      />

      <div className="relative mx-auto flex max-w-2xl flex-col items-center text-center">
        <p className="font-heading text-7xl leading-none font-bold tracking-tight sm:text-8xl md:text-9xl">
          <span className="text-primary-on-dark-large">{code.slice(0, 1)}</span>
          {code.slice(1)}
        </p>
        <h1 className="mt-6 text-balance font-heading text-3xl font-bold tracking-tight uppercase sm:text-4xl">
          {title}
        </h1>
        <p className="mt-5 max-w-lg text-balance text-lg text-white/70">{description}</p>
        {children && (
          <div className="mt-10 flex w-full flex-col gap-4 sm:w-auto sm:flex-row sm:justify-center">
            {children}
          </div>
        )}
      </div>
    </section>
  );
}

export const primaryButtonClass =
  "glow-cta group rounded-full bg-primary px-8 py-3.5 text-center text-sm font-semibold text-white hover:scale-105";

export const secondaryButtonClass =
  "rounded-full border border-white/20 px-8 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:bg-white/10";
