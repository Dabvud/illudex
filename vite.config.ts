/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Illudex",
        short_name: "Illudex",
        description: "Vollbild-Karten je Pokémon sammeln, Sets abhaken, Binderseiten bauen.",
        lang: "de",
        display: "standalone",
        theme_color: "#b3202a",
        background_color: "#14161c",
        icons: [
          { src: "pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "maskable-icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Daten und Kartenbilder nicht vorab laden: zu groß; zur Laufzeit puffern.
        globPatterns: ["**/*.{js,css,html,ico,png,svg}"],
        globIgnores: ["**/vorschau.png"],  // nur für Link-Vorschauen, nicht offline nötig
        runtimeCaching: [
          // Kartendaten ändern sich wöchentlich: sofort aus dem Cache, Aktualisierung im Hintergrund
          { urlPattern: /\/daten\/.*\.json$/, handler: "StaleWhileRevalidate", options: { cacheName: "daten" } },
          { urlPattern: /^https:\/\/assets\.tcgdex\.net\//, handler: "CacheFirst",
            options: { cacheName: "bilder", expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 60 } } },
        ],
      },
    }),
  ],
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.ts?(x)"],
    setupFiles: ["tests/setup.ts"],
    globals: true,
    testTimeout: 60000, // Pokédex-Liste mit 1025 Zeilen ist in jsdom unter Last langsam
  },
});
