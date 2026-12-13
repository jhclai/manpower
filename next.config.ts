import type { NextConfig } from "next";

// Static site for GitHub Pages (https://jhclai.github.io/manpower/).
// No server: the browser talks to Supabase directly and the database enforces every rule.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "/manpower";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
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
