import type { Metadata } from "next";
import localFont from "next/font/local";
import Commandes from "@/components/Commandes";
import "./globals.css";

// Polices sous licence OFL 1.1 (fichiers OFL-*.txt dans ./fonts), servies avec le site.
const texte = localFont({
  src: [
    { path: "./fonts/Barlow-Medium.ttf", weight: "500" },
    { path: "./fonts/Barlow-Bold.ttf", weight: "700" },
  ],
  variable: "--police-texte",
});
const titre = localFont({ src: "./fonts/LilitaOne-Regular.ttf", weight: "400", variable: "--police-titre" });

export const metadata: Metadata = {
  title: "Quête d'Akwa",
  description: "Un jeu d'aventure urbaine à Akwa, Douala.",
  robots: { index: false, follow: false }, // V2 preview: production canonical/indexing needs explicit approval.
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={`${texte.variable} ${titre.variable} h-full antialiased`}>
      <body className="h-full">
        <Commandes />
        {children}
      </body>
    </html>
  );
}
