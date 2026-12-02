import Image from "next/image";
import Link from "next/link";
import { socialLinks } from "@/lib/data";
import CookiePreferencesButton from "@/components/consent/CookiePreferencesButton";
import CurrentYear from "@/components/CurrentYear";
import {
  CONTACT_EMAIL,
  CONTACT_PHONE,
  FOUNDING_YEAR,
  LOCATION_LABEL,
} from "@/lib/contact";
import { TEAM_PAGE_ENABLED } from "@/lib/features";

const navLinks = [
  { href: "/#servicios", label: "Servicios" },
  { href: "/#portafolio", label: "Portafolio" },
  { href: "/#nosotros", label: "Nosotros" },
  ...(TEAM_PAGE_ENABLED ? [{ href: "/equipo", label: "Equipo" }] : []),
];

const legalLinks = [
  { href: "/aviso-de-privacidad", label: "Aviso de privacidad" },
  { href: "/terminos", label: "Términos de uso" },
];

export default function Footer() {
  return (
    <footer className="relative overflow-hidden rounded-tr-[80px] bg-page sm:rounded-tr-[160px] lg:rounded-tr-[280px]">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-grid" />

      <div className="relative mx-auto max-w-6xl px-6 pt-16 pb-10 sm:pt-20">
        <h2 className="max-w-3xl font-heading text-4xl leading-tight font-bold uppercase sm:text-5xl md:text-6xl">
          Llevando marcas al siguiente nivel desde{" "}
          <span className="highlight">{FOUNDING_YEAR}</span>
        </h2>

        <div className="mt-14 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <h3 className="mb-4 text-sm font-semibold tracking-wide text-text-tertiary uppercase">
              Ubicación
            </h3>
            <div className="flex items-center gap-3 text-sm text-text-secondary">
              <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                <MapPinIcon className="h-4 w-4" />
              </span>
              <span>{LOCATION_LABEL}</span>
            </div>
          </div>

          <div>
            <h3 className="mb-4 text-sm font-semibold tracking-wide text-text-tertiary uppercase">
              Contacto
            </h3>
            <ul className="space-y-3 text-sm text-text-secondary">
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                  <MailIcon className="h-4 w-4" />
                </span>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="transition-colors hover:text-text"
                >
                  {CONTACT_EMAIL}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                  <PhoneIcon className="h-4 w-4" />
                </span>
                <a
                  href={`tel:${CONTACT_PHONE.replace(/\s/g, "")}`}
                  className="transition-colors hover:text-text"
                >
                  {CONTACT_PHONE}
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-4 text-sm font-semibold tracking-wide text-text-tertiary uppercase">
              Navegación
            </h3>
            <ul className="space-y-2 text-sm text-text-secondary">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="transition-colors hover:text-text">
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/cotizar" className="transition-colors hover:text-text">
                  Cotizar
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <div className="mb-4 flex items-center gap-2">
              <Image src="/isotipo.png" alt="" width={32} height={32} />
              <span className="font-heading text-lg font-bold tracking-wide uppercase">
                D1SRUPTIVOS
              </span>
            </div>
            <p className="text-sm text-text/60">Te impulsamos al éxito.</p>

            <Link
              href="/cotizar"
              data-whatsapp-avoid
              className="glow-cta mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:scale-105"
            >
              Comenzar proyecto
            </Link>

            <div className="mt-6 flex gap-3">
              <a
                href={socialLinks.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-text/15 text-text-secondary transition-colors hover:border-primary hover:text-text"
              >
                <InstagramIcon />
              </a>
              <a
                href={socialLinks.facebook}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-text/15 text-text-secondary transition-colors hover:border-primary hover:text-text"
              >
                <FacebookIcon />
              </a>
              <a
                href={socialLinks.behance}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Behance"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-text/15 text-text-secondary transition-colors hover:border-primary hover:text-text"
              >
                <BehanceIcon />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col items-center gap-3 border-t border-border pt-6 text-center text-xs text-text/60 sm:flex-row sm:justify-between sm:text-left">
          <p>
            Todos los derechos reservados a{" "}
            <span className="font-semibold text-text">D1SRUPTIVOS</span>.{" "}
            <CurrentYear buildYear={new Date().getFullYear()} />.
          </p>
          <ul data-whatsapp-avoid className="flex flex-wrap justify-center gap-x-5 gap-y-2">
            {legalLinks.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="transition-colors hover:text-text">
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <CookiePreferencesButton className="cursor-pointer transition-colors hover:text-text" />
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}

function MapPinIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M20 10.5c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10.5" r="2.6" />
    </svg>
  );
}

function MailIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <rect x="2.5" y="4.5" width="19" height="15" rx="2.5" />
      <path d="m3 6 9 6 9-6" />
    </svg>
  );
}

function PhoneIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M6.6 10.8c1.4 2.8 3.8 5.2 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.4c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.4 0 .8-.2 1l-2.2 2.2Z" />
    </svg>
  );
}

function InstagramIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function FacebookIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M13.5 22v-8.5H16l.4-3.3h-2.9V8.1c0-.95.27-1.6 1.63-1.6H16.5V3.5C16.2 3.46 15.2 3.4 14 3.4c-2.5 0-4.2 1.5-4.2 4.4v2.4H7v3.3h2.8V22h3.7z" />
    </svg>
  );
}

function BehanceIcon() {
  return (
    <svg aria-hidden="true" focusable="false" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
      <path d="M4 7h5.3c2.9 0 4 1.2 4 3.1 0 1.3-.6 2.1-1.8 2.6 1.6.5 2.4 1.5 2.4 3.1 0 2.3-1.7 3.7-4.6 3.7H4V7zm2.5 5h2.5c1.1 0 1.8-.5 1.8-1.5s-.7-1.5-1.9-1.5H6.5V12zm0 5.4h2.7c1.3 0 2-.6 2-1.7s-.7-1.7-2.1-1.7H6.5v3.4zM20.9 9h-4.8V7.4h4.8V9zM14.7 15c.1 1.2 1 1.9 2.2 1.9.8 0 1.5-.4 1.8-1h2.2c-.4 1.8-2 2.8-4 2.8-2.7 0-4.5-1.8-4.5-4.6 0-2.7 1.8-4.7 4.4-4.7 2.7 0 4.4 2 4.3 5.6h-6.4zm4.1-1.5c-.1-1.1-.9-1.8-2-1.8-1.1 0-1.9.7-2.1 1.8h4.1z" />
    </svg>
  );
}
