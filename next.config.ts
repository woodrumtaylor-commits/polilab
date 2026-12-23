import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Files read from disk at runtime must ship with the server bundle.
  outputFileTracingIncludes: {
    // SQL migrations, applied the first time the database is opened.
    "/**": ["./drizzle/**/*"],
    // The lab preview shows variable labels next to the answer keys.
    "/instructor/labs/[labId]": ["./public/datasets/*/meta.json", "./public/datasets/*/data.bin.gz"],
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
