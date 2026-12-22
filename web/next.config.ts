import type { NextConfig } from "next";

// STATIC_EXPORT=1 : site entièrement statique dans out/ (Cloudflare, archive ZIP).
const statique = process.env.STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  ...(statique
    ? { output: "export", trailingSlash: true, images: { unoptimized: true } }
    : { cacheComponents: true, partialPrefetching: true }),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
