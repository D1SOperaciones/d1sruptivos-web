import { Inter } from "next/font/google";
import localFont from "next/font/local";

// Shared by the root layout and app/global-error.tsx (which renders its own <html>).
//
// Luam is only used through `.font-heading`, and every heading is bold, so
// only the 700 file is shipped and preloaded. Light/Regular stay in
// src/fonts/ in case a design needs them again: add them back here.
export const luam = localFont({
  variable: "--font-luam",
  src: [{ path: "../fonts/Luam-Bold.otf", weight: "700", style: "normal" }],
  display: "swap",
});

export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const fontVariables = `${luam.variable} ${inter.variable}`;
