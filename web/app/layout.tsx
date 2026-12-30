import type { Metadata } from "next";
import "./globals.css";
import "./fonts.css";


export const metadata: Metadata = {
  title: "Quête d'Akwa",
  description: "Une ville. Des histoires. Toute une vie. Un jeu d'aventure urbaine à Douala.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className="dark h-full antialiased">
      <body className="h-full bg-asphalte font-sans text-white">{children}</body>
    </html>
  );
}
