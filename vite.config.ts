import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// The public address used in canonical links, share previews and structured data. Set VITE_SITE_URL when it changes.
const DEFAULT_SITE_URL = "https://hellotoday.astonhumus.workers.dev"; // keep in sync with scripts/build-seo.mjs

const seoHtml = (siteUrl: string, searchConsoleToken: string): Plugin => ({
  name: "seo-html",
  transformIndexHtml: {
    order: "pre",
    handler: html => html
      .replaceAll("__SITE_URL__", siteUrl)
      // Google Search Console "HTML tag" verification: set VITE_GSC_VERIFICATION to the code it gives you
      .replace("<!--GSC-->", searchConsoleToken ? `<meta name="google-site-verification" content="${searchConsoleToken}">` : "")
  }
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "VITE_");
  const siteUrl = (env.VITE_SITE_URL || DEFAULT_SITE_URL).replace(/\/+$/, "");
  return {
  base: "./",
  build: { assetsInlineLimit: (file: string) => (file.endsWith(".woff2") ? false : undefined) }, // a font written into the CSS (data:) is blocked by the site's security policy (public/_headers)
  plugins: [
    react(),
    seoHtml(siteUrl, env.VITE_GSC_VERIFICATION ?? ""),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      workbox: {
        // Everything the app needs (code, map borders, bundled places/songs/checklist) is cached on first visit.
        globPatterns: ["**/*.{js,css,html,svg,png,json,woff2}"],
        globIgnores: ["data/regions/**", "place/**", "places-in/**"], // place/** = the static pages for search engines (scripts/build-seo.mjs): fetched from the network, not precached // 7 MB of borders for every country: fetched (and then cached) only for the countries someone opens
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: "index.html",
        navigateFallbackDenylist: [/^\/(place|places-in)\//], // these are real pages, not the app
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        runtimeCaching: [{
          urlPattern: /\/data\/regions\/[A-Z]+\.json$/,
          handler: "StaleWhileRevalidate",
          options: { cacheName: "regions", expiration: { maxEntries: 30 }, cacheableResponse: { statuses: [200] } }
        }, {
          // Map pieces you have looked at keep working offline. Cache-first, capped so it can't grow without limit.
          urlPattern: /^https:\/\/tiles\.openfreemap\.org\/(planet|natural_earth)\/.+\.(pbf|png)$/,
          handler: "CacheFirst",
          options: {
            cacheName: "map-tiles",
            expiration: { maxEntries: 3000, maxAgeSeconds: 60 * 60 * 24 * 30 },
            cacheableResponse: { statuses: [0, 200] }
          }
        }, {
          // The map's style, fonts and symbols: shown from the cache straight away, refreshed in the background.
          urlPattern: /^https:\/\/tiles\.openfreemap\.org\/(styles|fonts|sprites|planet$)/,
          handler: "StaleWhileRevalidate",
          options: { cacheName: "map-style", expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 }, cacheableResponse: { statuses: [0, 200] } }
        }]
      },
      manifest: {
        id: "./",
        name: "Explore Hack",
        short_name: "Explore Hack",
        description: "Tourist places, food, stays and services by state, a song lyrics library and a trip checklist. Works offline.",
        lang: "en",
        start_url: "./",
        scope: "./",
        display: "standalone",
        orientation: "any",
        theme_color: "#ffffff",
        background_color: "#ffffff",
        categories: ["travel", "navigation", "lifestyle"],
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }
        ],
        shortcuts: [
          { name: "Places", url: "./#/places", icons: [{ src: "icon-192.png", sizes: "192x192" }] },
          { name: "Saved", url: "./#/saved", icons: [{ src: "icon-192.png", sizes: "192x192" }] },
          { name: "Songs", url: "./#/music", icons: [{ src: "icon-192.png", sizes: "192x192" }] },
          { name: "Checklist", url: "./#/checklist", icons: [{ src: "icon-192.png", sizes: "192x192" }] }
        ]
      }
    })
  ]
};
});
