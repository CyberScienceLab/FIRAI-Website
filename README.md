# firai-site

The Astro static site for **FIRAI** (Forensic Investigation Reference for AI)
— the matrix home page and technique pages — generated entirely from the
[`firai-data`](https://github.com/CyberScienceLab/FIRAI-Data) submodule.
Deployed at **firai.cybersciencelab.com**.

This plays the role `atlas-website` plays for MITRE ATLAS: a thin
presentation layer with no editorial content of its own. Every fact you see
rendered here traces back to a YAML record in `firai-data`; if something's
wrong, fix it there, not here.

## Getting started

```bash
git clone --recurse-submodules https://github.com/CyberScienceLab/FIRAI-Website.git
cd firai-site
npm install
npm run dev
```

Already cloned without `--recurse-submodules`?

```bash
git submodule update --init --recursive
```

## How data flows in

`src/lib/afirm.ts` reads `firai-data/src/**/*.yaml` directly at Astro's
build time (Node, server-side — never shipped to the browser) and assembles
it the same way `firai-data/tools/compile.py` does. `firai-data`'s own CI
(pytest) is the source of truth for data correctness; this repo's `getStaticPaths`
calls simply assume it already passed.

Only techniques with a `description` in the data get a rendered detail page
(`hasDetailPage()` in `afirm.ts`) — everything else shows in the matrix as
plain text, not a link, until its flagship content is written upstream.

If you change something in `firai-data` and don't see it reflected here:

```bash
git submodule update --remote --merge firai-data
```

Note the dev server caches parsed YAML in memory for the process lifetime —
editing `firai-data/*.yaml` while `astro dev` is running won't show up until
the server restarts, even though Vite's file watcher logs the change.

## Structure

```
src/
  lib/afirm.ts          # loads + types the firai-data submodule
  layouts/Base.astro    # shared page chrome (header/footer, global.css import)
  components/
    PageHeader.astro     # navy masthead w/ breadcrumbs
    Section.astro        # heading + rule + content block
  pages/
    index.astro           # home: the EC x phase matrix + cross-cutting phase bands
    techniques/[id]/index.astro  # one page per technique with real content, statically generated
firai-data/              # git submodule — do not edit here, edit upstream
```

## Design system

Editorial/academic house style shared across CyberScienceLab sites: sharp
corners, no card chrome, hairline rules for structure, serif body /
sans headings (`@fontsource-variable/inter` + `@fontsource-variable/source-serif-4`,
self-hosted — no Google Fonts), navy/red brand tokens in `src/styles/global.css`
(Tailwind v4 `@theme`). Red is an accent (links, rules, badges), never a large
fill.

## Deployment

- **Production — GitHub Pages** (mirrors the ATLAS pattern): `.github/workflows/deploy.yml`.
  Builds on push to `main`, pulls the latest `firai-data` main on every run
  (`git submodule update --remote --merge`), writes a `CNAME` file for
  `firai.cybersciencelab.com`, and deploys via `actions/deploy-pages`.
- **PR previews — Cloudflare Pages**: `.github/workflows/preview.yml`. Builds
  every PR and deploys it via `cloudflare/pages-action`, which comments the
  preview URL onto the PR. Requires `CLOUDFLARE_API_TOKEN` (with Cloudflare
  Pages:Edit permission) and `CLOUDFLARE_ACCOUNT_ID` repo secrets, and a
  Cloudflare Pages project that already exists (the workflow deploys to it,
  it doesn't create it).
- **Netlify** (`netlify.toml`): an alternative to GitHub Pages for production,
  not both at once. Set the custom domain in the Netlify dashboard and enable
  submodule checkout in Build & deploy settings.

Data-change rebuilds aren't fully wired up yet: `deploy.yml` listens for a
`repository_dispatch` (`firai-data-updated`) so a `firai-data` commit can
trigger an immediate rebuild instead of waiting for the next unrelated push
to this repo, but `firai-data`'s own CI doesn't send that dispatch yet — see
the comment at the top of `deploy.yml`.

## Not yet built (by design, per the build spec)

No Navigator (layer-annotation tool) yet — that's a future `firai-navigator`
/ `firai-navigator-data` pair, deliberately deferred. No case-applications
content — that pipeline is private/editorial and ships zero public entries
in v0.1.
