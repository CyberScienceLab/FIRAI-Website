# afirm-site

The Astro static site for **AFIRM** — matrix, technique pages, evidence
classes, readiness measures, and GAP records — generated entirely from the
[`afirm-data`](https://github.com/cybersciencelab/afirm-data) submodule.
Deployed at **afirm.cybersciencelab.com**.

This plays the role `atlas-website` plays for MITRE ATLAS: a thin
presentation layer with no editorial content of its own. Every fact you see
rendered here traces back to a YAML record in `afirm-data`; if something's
wrong, fix it there, not here.

## Getting started

```bash
git clone --recurse-submodules https://github.com/cybersciencelab/afirm-site.git
cd afirm-site
npm install
npm run dev
```

Already cloned without `--recurse-submodules`?

```bash
git submodule update --init --recursive
```

## How data flows in

`src/lib/afirm.ts` reads `afirm-data/src/**/*.yaml` directly at Astro's
build time (Node, server-side — never shipped to the browser) and assembles
it the same way `afirm-data/tools/compile.py` does. `afirm-data`'s own CI
(pytest) is the source of truth for data correctness; this repo's `getStaticPaths`
calls simply assume it already passed.

If you change something in `afirm-data` and don't see it reflected here:

```bash
git submodule update --remote --merge afirm-data
```

## Structure

```
src/
  lib/afirm.ts          # loads + type the afirm-data submodule
  layouts/Base.astro    # shared page chrome
  components/           # Stat, etc.
  pages/
    index.astro          # home
    matrix/index.astro    # EC x phase grid + cross-cutting phase bands
    techniques/
      index.astro          # full technique list by phase
      [id]/index.astro      # one page per technique, statically generated
    evidence-classes/index.astro
    readiness/index.astro
    gaps/index.astro
afirm-data/              # git submodule — do not edit here, edit upstream
```

## Deployment

Two supported targets — pick one:

- **GitHub Pages** (default, mirrors the ATLAS pattern): `.github/workflows/deploy.yml`.
  Builds on push to `main`, writes a `CNAME` file for `afirm.cybersciencelab.com`,
  and deploys via `actions/deploy-pages`. Point the domain's DNS at GitHub
  Pages per [GitHub's custom-domain docs](https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site).
- **Netlify**: `netlify.toml`. Set the custom domain in the Netlify
  dashboard and enable submodule checkout in Build & deploy settings.

Either way, wire a webhook/`repository_dispatch` from `afirm-data`'s CI so a
merged data change triggers a site rebuild without a manual submodule bump —
see the comment at the top of `deploy.yml`.

## Not yet built (by design, per the build spec)

No Navigator (layer-annotation tool) yet — that's a future `afirm-navigator`
/ `afirm-navigator-data` pair, deliberately deferred (Part VI: "Don't split
out a Navigator repo yet"). No case-applications content — that pipeline is
private/editorial and ships zero public entries in v0.1.
