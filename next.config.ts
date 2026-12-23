import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the development badge off the sidebar sign-out control.
  devIndicators: false,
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
