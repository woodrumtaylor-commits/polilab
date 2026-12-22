import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // NEXT_DIST_DIR lets several dev servers run side by side, each with its own build folder.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // SQL migrations are read from disk at runtime, so they must ship with the server bundle.
  outputFileTracingIncludes: {
    "/**": ["./drizzle/**/*"],
  },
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
