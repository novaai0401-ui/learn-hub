import type { MetadataRoute } from "next";

// Static so the Android build (output: "export") can emit it as a file.
export const dynamic = "force-static";

/** Lets phones and desktops install LearnHub ("Add to Home Screen") as a full-screen app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LearnHub",
    short_name: "LearnHub",
    description: "Interview prep: read, run and master every track in one place.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#0b0d12",
    theme_color: "#0b0d12",
    categories: ["education", "developer"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
