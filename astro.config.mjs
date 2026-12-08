import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// firai.cybersciencelab.com is served at the domain root (CNAME on GitHub
// Pages), so `base` stays "/".
export default defineConfig({
  site: "https://firai.cybersciencelab.com",
  base: "/",
  build: { format: "directory" },
  // Writes sitemap-index.xml + sitemap-0.xml at build time; public/robots.txt
  // points search engines at it. The 404 page is left out.
  integrations: [sitemap({ filter: (page) => !page.endsWith("/404/") })],
});
