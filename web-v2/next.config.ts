import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

// En développement, on essaie aussi le jeu depuis un téléphone du même réseau.
const adresses = Object.values(networkInterfaces()).flat().filter((a) => a?.family === "IPv4" && !a.internal).map((a) => a!.address);

// Le jeu se joue sans compte : le site est entièrement statique (out/).
const nextConfig: NextConfig = {
  allowedDevOrigins: adresses,
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
