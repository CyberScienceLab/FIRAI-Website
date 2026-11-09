import { defineConfig } from "astro/config";

// firai.cybersciencelab.com is served at the domain root (CNAME on GitHub
// Pages), so `base` stays "/".
export default defineConfig({
  site: "https://firai.cybersciencelab.com",
  base: "/",
  build: { format: "directory" },
});
