import type { Metadata } from "next";
import Essai from "./Essai";

export const metadata: Metadata = { title: "Commandes — Quête d'Akwa", robots: { index: false } };

export default function Page() {
  return <Essai />;
}
