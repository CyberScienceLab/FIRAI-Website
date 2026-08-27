import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// firai.cybersciencelab.com is served at the domain root (CNAME on GitHub
// Pages, or a custom domain on Netlify) - so `base` stays "/". If this ever
// moves to project-pages style hosting (username.github.io/firai-site),
// set `base: "/firai-site"` and update firai-data's asset-relative paths.
export default defineConfig({
  site: "https://firai.cybersciencelab.com",
  base: "/",
  build: {
    format: "directory",
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
