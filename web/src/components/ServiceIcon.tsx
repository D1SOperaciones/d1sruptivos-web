import Icon, { type IconName } from "./Icon";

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

const icons: Record<IconKey, IconName> = {
  calendar: "calendar_month",
  music: "music_note",
  mail: "mail",
  trend: "trending_up",
  gem: "diamond",
  globe: "language",
  megaphone: "campaign",
  chat: "forum",
  sparkles: "auto_awesome",
  layout: "dashboard",
  image: "image",
  pointer: "ads_click",
};

export default function ServiceIcon({
  label,
  tone = "solid",
  size = "md",
}: {
  label: string;
  tone?: "solid" | "inverse";
  size?: "md" | "lg";
}) {
  const large = size === "lg";
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${
        large ? "h-14 w-14 rounded-2xl" : "h-8 w-8 rounded-full"
      } ${
        tone === "inverse" ? "bg-white text-primary" : "bg-primary text-white"
      }`}
    >
      <Icon name={icons[iconFor(label)]} size={large ? 30 : 18} />
    </span>
  );
}
