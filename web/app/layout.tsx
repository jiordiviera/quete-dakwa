import type { Metadata } from "next";
import { Baloo_2, Nunito } from "next/font/google";
import "./globals.css";

// Polices libres (OFL), hébergées avec le jeu par Next : Nunito pour le texte, Baloo 2 pour les titres
const text = Nunito({ subsets: ["latin"], variable: "--police-texte" });
const title = Baloo_2({ subsets: ["latin"], variable: "--police-titre" });

export const metadata: Metadata = {
  title: "Quête d'Akwa",
  description: "Une ville. Des histoires. Toute une vie. Un jeu d'aventure urbaine à Douala.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`h-full antialiased ${text.variable} ${title.variable}`}>
      <body className="h-full bg-asphalte font-sans text-white">{children}</body>
    </html>
  );
}
