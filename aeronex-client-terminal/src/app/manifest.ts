/**
 * Patch 18 (M7 part 1) — Web App Manifest for the Client Terminal.
 *
 * Makes the trader terminal installable as a PWA on mobile (iOS Safari
 * Add-to-Home-Screen, Android Chrome WebAPK) and desktop browsers. The
 * manifest is served at `/manifest.webmanifest` by Next.js' App Router
 * convention, and is referenced via the `metadata.manifest` field of
 * the root layout.
 */
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "AVORA CAPITAL Client Terminal",
    short_name: "AVORA CAPITAL",
    description:
      "Institutional chart-first trading terminal for AVORA CAPITAL clients.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#05070B",
    theme_color: "#05070B",
    icons: [
      // G8 (Phase 2D) — PWA install icons. The PNGs are listed twice each
      // (purpose: "any" + "maskable") because the Next.js Manifest type
      // only accepts a single purpose value per entry. Browsers de-dupe
      // by src and use the entry whose purpose matches the install
      // context (any = browser-tab favicon / Add-to-Home-Screen, maskable
      // = Android adaptive-icon crop). The brand A glyph is centered
      // inside the 80% safe zone so the OS crop mask never clips it.
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      {
        src: "/avora-mark.png",
        sizes: "256x162",
        type: "image/png",
        purpose: "any",
      },
    ],
    categories: ["finance", "business", "productivity"],
  };
}
