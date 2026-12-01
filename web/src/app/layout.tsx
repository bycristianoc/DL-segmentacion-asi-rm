import type { Metadata } from "next";
import { JetBrains_Mono, Onest } from "next/font/google";
import "./globals.css";

const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin"],
});

const mono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Segmentación sacroilíaca en RM",
  description: "Visor académico de la articulación sacroilíaca. No es un dispositivo médico.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${onest.variable} ${mono.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
