"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { TEAM_PAGE_ENABLED } from "@/lib/features";

const links = [
  { href: "/#servicios", label: "Servicios" },
  { href: "/#portafolio", label: "Portafolio" },
  { href: "/#nosotros", label: "Nosotros" },
  ...(TEAM_PAGE_ENABLED ? [{ href: "/equipo", label: "Equipo" }] : []),
];

const MOBILE_MENU_ID = "mobile-menu";

/*
 * Mobile menu = disclosure pattern (not a modal): the button exposes
 * aria-expanded/aria-controls, Esc closes it and returns focus to the button,
 * and it closes on navigation and when the viewport grows to desktop.
 */
export default function Nav() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  // Close on route change (render-time state adjustment, no effect needed).
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    const desktop = window.matchMedia("(min-width: 48rem)");
    const onChange = () => {
      if (desktop.matches) setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    desktop.addEventListener("change", onChange);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      desktop.removeEventListener("change", onChange);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-page/90 backdrop-blur">
      <nav aria-label="Principal">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link
            href="/"
            aria-label="D1SRUPTIVOS, ir al inicio"
            className="flex items-center gap-2"
            onClick={() => setOpen(false)}
          >
            {/* Decorative: the wordmark next to it is the visible name. */}
            <Image src="/isotipo.png" alt="" width={32} height={32} />
            <span className="font-heading text-lg font-bold tracking-wide uppercase">
              D1SRUPTIVOS
            </span>
          </Link>

          <ul className="hidden items-center gap-8 md:flex">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm font-medium text-text/80 transition-colors hover:text-text"
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link
                href="/cotizar"
                className="glow-cta rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:scale-105"
              >
                Cotiza tu proyecto
              </Link>
            </li>
          </ul>

          <button
            ref={buttonRef}
            type="button"
            aria-label={open ? "Cerrar menú" : "Abrir menú"}
            aria-expanded={open}
            aria-controls={MOBILE_MENU_ID}
            className="-mr-2 flex h-11 w-11 flex-col items-center justify-center gap-1.5 rounded-full md:hidden"
            onClick={() => setOpen((v) => !v)}
          >
            <span aria-hidden="true" className={`h-0.5 w-6 bg-text transition-transform motion-reduce:transition-none ${open ? "translate-y-2 rotate-45" : ""}`} />
            <span aria-hidden="true" className={`h-0.5 w-6 bg-text transition-opacity motion-reduce:transition-none ${open ? "opacity-0" : ""}`} />
            <span aria-hidden="true" className={`h-0.5 w-6 bg-text transition-transform motion-reduce:transition-none ${open ? "-translate-y-2 -rotate-45" : ""}`} />
          </button>
        </div>

        <div
          id={MOBILE_MENU_ID}
          hidden={!open}
          className="border-t border-border px-6 py-4 md:hidden"
        >
          <ul className="flex flex-col gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="block rounded-lg py-2.5 text-sm font-medium text-text/80"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li className="mt-3">
              <Link
                href="/cotizar"
                className="block rounded-full bg-primary px-5 py-2.5 text-center text-sm font-semibold text-white"
                onClick={() => setOpen(false)}
              >
                Cotiza tu proyecto
              </Link>
            </li>
          </ul>
        </div>
      </nav>
    </header>
  );
}
