import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// afirm.cybersciencelab.com is served at the domain root (CNAME on GitHub
// Pages, or a custom domain on Netlify) - so `base` stays "/". If this ever
// moves to project-pages style hosting (username.github.io/afirm-site),
// set `base: "/afirm-site"` and update afirm-data's asset-relative paths.
export default defineConfig({
  site: "https://afirm.cybersciencelab.com",
  base: "/",
  build: {
    format: "directory",
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
