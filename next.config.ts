import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.ARVES_NEXT_DIST_DIR || '.next',
  devIndicators: false,
  /* config options here */
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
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
