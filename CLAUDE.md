# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Astro 7 static site for **FIRAI** (Forensic Investigation Reference for AI), deployed at firai.cybersciencelab.com. It is a thin presentation layer with no editorial content of its own: every fact rendered comes from YAML in the `firai-data/` git submodule (github.com/CyberScienceLab/FIRAI-Data). Content fixes belong upstream in `firai-data`, not in this repo's pages.

## Commands

Site (repo root):

```bash
npm install
npm run dev        # astro dev
npm run build      # astro build -> dist/ (what CI runs; there are no site tests or linter)
npm run preview
git submodule update --init --recursive        # if firai-data/ is empty
git submodule update --remote --merge firai-data  # pull latest data
```

`npm run check-data` runs `scripts/check-data.mjs`, a launch-readiness audit of the submodule: integrity errors always fail; `npm run check-data -- --strict` also fails on launch blockers (graded techniques without references, `verify` references, "pending" notes, dead CONTRIBUTING links).

Data submodule (`cd firai-data`, Python 3.12):

```bash
pip install -r requirements.txt
pytest                                   # schema + referential integrity + content rules
pytest tests/test_validate.py::test_technique_ids_unique   # single test
python tools/compile.py                  # src/ -> dist/FIRAI.yaml + dist/FIRAI.json
```

## Architecture

- **Data loading**: [src/lib/firai.ts](src/lib/firai.ts) reads `firai-data/src/**/*.yaml` at build time (Node only, never shipped to the browser). It re-implements the merge logic of `firai-data/tools/compile.py` in JS so the site build needs no Python. If you change how records are assembled in one, keep the other in step. It assumes upstream pytest already passed and does only structural assembly.
- **Caching gotcha**: `loadData()` caches parsed data for the process lifetime. Edits to `firai-data/*.yaml` while `astro dev` is running won't appear until you restart the server.
- **Display rules** live in `firai.ts` (`footprint`, `isPhaseBand`, `matrixCell`, `phaseBands`, `gapPhases`, `mentions`, `techniquesUsingReadiness`, `neighbours`, `lifecycleView`, `searchIndex`, `toBlocks`…). Pages should call these rather than re-deriving labels.
- **Data-driven wording**: grade meanings (`MATURITY_MEANING`) and the glossary's court alignments come from `firai-data/src/maturity.yaml`; the version (`FIRAI_VERSION`, `FIRAI_RELEASE`) comes from `firai-data/VERSION`. Don't hard-code either in pages.
- **Phase-wide techniques** put a *phase ID* (e.g. `P01`) in `evidence_classes` instead of EC IDs (`isPhaseBand()`). They show a full footprint and a "Whole phase" band, sit in the grid's "Whole phase" row, and are excluded from per-EC cells. Techniques belong to phases, not cells: the matrix is a view, not the storage model.
- **Home page** ([src/pages/index.astro](src/pages/index.astro)): hero, evidence "ladder", and the matrix with two views (by phase / by evidence class) plus client-side access, maturity and text filters (inline script; view choice saved in `localStorage`).
- **Technique pages** ([src/pages/techniques/[id]/index.astro](src/pages/techniques/[id]/index.astro)) are generated for *every* technique. No `description` means a "Core entry" stub, and `notes` render as "Summary". `description`/`notes` are split into blocks by blank lines, and a multi-line block renders as a list. There is no markdown pipeline. Related gaps are found by scanning notes/description for `G####` IDs; gap↔readiness links work the same way.
- **Other pages**: techniques index, evidence, readiness, gaps, glossary, about, 404. All counts and lists come from data; only prose (About principles, glossary definitions) is hard-coded.
- **Shared chrome** in [src/layouts/Base.astro](src/layouts/Base.astro): RFC banner, nav, header search (index served as `/search-index.json` by [src/pages/search-index.json.ts](src/pages/search-index.json.ts) and fetched on first use), footer, Open Graph/Twitter tags and optional JSON-LD (`jsonLd` prop; builders in [src/lib/seo.ts](src/lib/seo.ts)). `@astrojs/sitemap` writes the sitemap and `public/robots.txt` points to it. Components: `Maturity` (badge), `Access` (W/G/B icons), `Footprint` (7-cell EC strip), `TechCard` (matrix card), `Lifecycle` (NIST AI RMF stage chips), `PageHead`.

## Design system

The v0.1 UI design: plain hand-written CSS in [src/styles/global.css](src/styles/global.css) (no Tailwind or other framework). IBM Plex Sans for UI text and Source Serif 4 for prose, both self-hosted via `@fontsource-variable` (no Google Fonts). Tokens are CSS variables on `:root` (`--ink`, `--blue`, `--paper`, `--line`…), and `--v1`…`--v7` are the evidence-class volatility colours (EC01 → EC07). Maturity styling is the `.mat-Established/Demonstrated/Proposed` classes. Prefer reusing existing classes (`.entry`, `.panel`, `.chip`, `.dtable`, `.callout`…) over adding new ones.

## firai-data conventions (when editing the submodule)

- IDs: `P##` phases, `EC##` evidence classes, `T####` techniques (first two digits = home phase, e.g. T03xx is in P03), `T####.###` sub-techniques (`sub_of`), `R####` readiness measures, `G####` gaps. IDs are never reused; retire records via `status` plus `aliases`/`supersedes`/`replaced_by`.
- Techniques live in `src/techniques/P0X.yaml`, one file per phase.
- `tests/test_validate.py` enforces `claim_profile.does_establish`/`does_not_establish` on a hard-coded set of "written" IDs. Add an ID to that set when you bring its page up to full content.
- A guard test rejects private-spec markers (`[ACTION`, `[verify]`, `Ali-ratified`, `page-provenance`, `INTERNAL DRAFT`) and the whole-word names `Ali`/`Zain` anywhere in `src/`.
- Safer-grade rule: when a maturity grade is ambiguous, use the lower one. Reference `status` is `active` only after the citation has actually been checked, otherwise `verify`.
- Never commit `firai-data/dist/`.

## Deployment

- Production: GitHub Pages via `.github/workflows/deploy.yml` on push to `main`. It pulls the latest `firai-data` main on each run and writes the `CNAME`. A `repository_dispatch` (`firai-data-updated`) hook exists, but firai-data's CI doesn't send it yet.
- PR previews: Cloudflare Pages via `.github/workflows/preview.yml` (project `afirm-site`). The explicit `branch:` input stops PRs from deploying to production.
- `build-check.yml` runs `npm run build` on PRs. CI uses Node 22, which wrangler v4 requires.
- `netlify.toml` is an alternative to GitHub Pages. Use one or the other, not both.
- `astro.config.mjs` keeps `base: "/"` because the site is served at a domain root.

Not built yet, by design: the Navigator (layer annotation tool) and public case-applications content.
