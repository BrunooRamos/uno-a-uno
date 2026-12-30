import type { Metadata, Viewport } from "next";
import { Archivo } from "next/font/google";
import "./globals.css";

// `subsets` es solo lo que se precarga. Un nombre con letras de otro idioma baja lo suyo cuando hace falta.
const archivo = Archivo({ subsets: ["latin"], axes: ["wdth"], variable: "--letra", display: "swap" });

const dominio = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(dominio ? `https://${dominio}` : "http://localhost:3000"),
  title: { default: "Uno a uno, la gente de Punta Tech", template: "%s, Uno a uno" },
  description: "Contá qué buscás y qué ofrecés, y armá tus reuniones del 6 al 12 de enero en Punta del Este.",
  // Es un directorio de personas: no tiene que aparecer en buscadores.
  robots: { index: false, follow: false },
  // Con "no-referrer" el navegador manda «Origin: null» y Next rechaza lo que se toca antes de que cargue el JS.
  referrer: "same-origin",
};
export const viewport: Viewport = { themeColor: "#dcebe6", viewportFit: "cover" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-UY" className={archivo.variable}>
      <body>{children}</body>
    </html>
  );
}
