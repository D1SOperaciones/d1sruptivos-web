import type { ReactNode } from "react";

type IconKey =
  | "calendar"
  | "music"
  | "mail"
  | "trend"
  | "gem"
  | "globe"
  | "megaphone"
  | "chat"
  | "sparkles"
  | "layout"
  | "image"
  | "pointer";

const iconRules: [RegExp, IconKey][] = [
  [/estacional/, "calendar"],
  [/tiktok/, "music"],
  [/email|correo/, "mail"],
  [/comercial|escalab/, "trend"],
  [/branding|marca|identidad/, "gem"],
  [/website|e-commerce|sitio|landing|\bweb\b/, "globe"],
  [/\bads\b|campañ|publicidad/, "megaphone"],
  [/\bia\b/, "sparkles"],
  [/redes|meta|contenido|threads/, "chat"],
  [/ux\/ui|interfaz/, "layout"],
  [/photoshop|gráfico|grafico/, "image"],
  [/figma|prototip/, "pointer"],
];

function iconFor(label: string): IconKey {
  const text = label.toLowerCase();
  return iconRules.find(([rule]) => rule.test(text))?.[1] ?? "sparkles";
}

const icons: Record<IconKey, ReactNode> = {
  calendar: (
    <>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </>
  ),
  mail: (
    <>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-10 6L2 7" />
    </>
  ),
  trend: (
    <>
      <path d="m22 7-8.5 8.5-5-5L2 17" />
      <path d="M16 7h6v6" />
    </>
  ),
  gem: (
    <>
      <path d="M6 3h12l4 6-10 13L2 9z" />
      <path d="M11 3 8 9l4 13 4-13-3-6" />
      <path d="M2 9h20" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </>
  ),
  megaphone: (
    <>
      <path d="m3 11 18-5v12L3 14v-3z" />
      <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
    </>
  ),
  chat: <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />,
  sparkles: (
    <>
      <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
      <path d="M19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z" />
    </>
  ),
  layout: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M9 21V9" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="9" cy="9" r="2" />
      <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
    </>
  ),
  pointer: (
    <path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z" />
  ),
};

export default function ServiceChip({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2.5 rounded-full bg-primary px-5 py-3 text-sm font-semibold tracking-wide text-white sm:text-base">
      <svg
        aria-hidden
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="shrink-0"
      >
        {icons[iconFor(label)]}
      </svg>
      {label}
    </span>
  );
}
