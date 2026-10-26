import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // PGlite and Pyodide work faster with COOP/COEP but do not require them.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        ],
      },
      // In development, never let the browser keep pages: a page cached from an earlier
      // server run would hydrate with old client code and fail with a hydration mismatch.
      ...(process.env.NODE_ENV === "development"
        ? [{ source: "/((?!_next/).*)", headers: [{ key: "Cache-Control", value: "no-store, must-revalidate" }] }]
        : []),
    ];
  },
};

export default nextConfig;
