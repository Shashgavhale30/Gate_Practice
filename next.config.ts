import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Use standalone output for Docker/Render; let Vercel use its native Next.js runtime.
  output: process.env.VERCEL === "1" ? undefined : "standalone",
  serverExternalPackages: ["pdf-parse", "sanitize-html", "bcryptjs"],
  images: {
    unoptimized: true,
  },
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;
