import type { NextConfig } from "next";

// The Android app ships a static export (`npm run mobile:build`): no server, so no route handlers or headers.
const isExport = process.env.LEARNHUB_EXPORT === "1";

const nextConfig: NextConfig = {
  // The export build parks src/app/api, which the type stubs from other builds (.next*, types/validator.ts)
  // still import; the normal build type-checks the same code, so the export skips it.
  ...(isExport ? { output: "export" as const, trailingSlash: true, images: { unoptimized: true }, typescript: { ignoreBuildErrors: true } } : {}),
  // `npm run build:check` builds into .next-check so it can run beside a live `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The desktop app ships the self-contained server (node server.js) instead of the whole node_modules folder.
  ...(process.env.LEARNHUB_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  // Paths built from process.cwd() make the tracer copy whole project folders into the standalone server.
  // Keep out personal notes, sources, build output (desktop/build would nest itself) and audit files.
  outputFileTracingExcludes: {
    "*": ["notes/**", "src/**", "workbench/**", "desktop/**", "audit/**", "scripts/**", ".next-check/**", ".next/**", ".git/**", "out/**", ".next-mobile/**", "android/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(isExport ? {} : { headers }),
};

async function headers() {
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
}

export default nextConfig;
