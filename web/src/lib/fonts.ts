import { Inter } from "next/font/google";
import localFont from "next/font/local";

// Shared by the root layout and app/global-error.tsx (which renders its own <html>).
export const luam = localFont({
  variable: "--font-luam",
  src: [
    { path: "../fonts/Luam-Light.otf", weight: "300", style: "normal" },
    { path: "../fonts/Luam-Regular.otf", weight: "400", style: "normal" },
    { path: "../fonts/Luam-Bold.otf", weight: "700", style: "normal" },
  ],
});

export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const fontVariables = `${luam.variable} ${inter.variable}`;
