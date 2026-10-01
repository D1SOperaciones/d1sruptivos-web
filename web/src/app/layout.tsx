import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import "./globals.css";

const luam = localFont({
  variable: "--font-luam",
  src: [
    { path: "../fonts/Luam-Light.otf", weight: "300", style: "normal" },
    { path: "../fonts/Luam-Regular.otf", weight: "400", style: "normal" },
    { path: "../fonts/Luam-Bold.otf", weight: "700", style: "normal" },
  ],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// [PLACEHOLDER: dominio real] — actualizar cuando se defina el dominio de producción.
const siteUrl = "https://tu-dominio.com";
const title = "D1SRUPTIVOS — Te impulsamos al éxito";
const description =
  "Agencia de marketing digital y branding. Estrategia, creatividad y diseño para impulsar tu marca al éxito.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  icons: {
    icon: "/isotipo.png",
  },
  openGraph: {
    title,
    description,
    url: siteUrl,
    siteName: "D1SRUPTIVOS",
    locale: "es_MX",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${luam.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-bg-dark text-white">
        <Nav />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
