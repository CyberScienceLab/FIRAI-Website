import { defineConfig } from "astro/config";

// firai.cybersciencelab.com is served at the domain root (CNAME on GitHub
// Pages, or a custom domain on Netlify) - so `base` stays "/". If this ever
// moves to project-pages style hosting (username.github.io/firai-site),
// set `base: "/firai-site"` and update the url() helper in src/lib/afirm.ts.
export default defineConfig({
  site: "https://firai.cybersciencelab.com",
  base: "/",
  build: {
    format: "directory",
  },
});
