// Launch-readiness audit for the firai-data submodule.
//   npm run check-data            report only (exit 0 unless integrity is broken)
//   npm run check-data -- --strict  also fail on launch blockers
// Integrity errors (broken references) always fail. Launch blockers are
// content gaps that contradict FIRAI's own published principles.
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import glob from "fast-glob";

const SRC = path.resolve("firai-data", "src");
const load = (p) => yaml.load(fs.readFileSync(path.join(SRC, p), "utf8")) ?? [];
const loadAll = (pat) => glob.sync(pat, { cwd: SRC }).sort().flatMap((f) => [].concat(load(f)));

const phases = load("phases.yaml"), ecs = load("evidence-classes.yaml");
const T = loadAll("techniques/*.yaml"), R = loadAll("readiness/*.yaml"), G = loadAll("gaps/*.yaml");
const ids = new Set([...T, ...R, ...G, ...ecs, ...phases].map((x) => x.id));
const tids = new Set(T.map((t) => t.id));
const errors = [], blockers = [], warnings = [];

for (const t of T) {
  if (!phases.some((p) => p.id === t.phase)) errors.push(`${t.id}: unknown phase ${t.phase}`);
  if (t.sub_of && !tids.has(t.sub_of)) errors.push(`${t.id}: sub_of ${t.sub_of} missing`);
  for (const e of t.evidence_classes) if (!ids.has(e)) errors.push(`${t.id}: evidence class ${e} missing`);
  for (const r of t.readiness_measures ?? []) if (!R.some((x) => x.id === r.id)) errors.push(`${t.id}: readiness ${r.id} missing`);
  const prose = JSON.stringify([t.notes, t.description, t.claim_profile]);
  for (const m of prose.matchAll(/\b(T\d{4}(?:\.\d{3})?|R\d{4}|G\d{4}|EC\d{2})\b/g)) if (!ids.has(m[1])) errors.push(`${t.id}: prose cites unknown ${m[1]}`);

  if (t.maturity.base !== "Proposed" && !(t.references ?? []).length)
    blockers.push(`${t.id} (${t.maturity.base}) has no references [CONTRIBUTING principle 1]`);
  if (t.maturity.base === "Proposed" && !(t.references ?? []).length)
    warnings.push(`${t.id} (Proposed) has no references or originality rationale [principle 1]`);
  if (/pending/i.test(t.notes ?? "")) blockers.push(`${t.id}: notes say a citation is pending`);
  for (const r of t.references ?? []) if (r.status === "verify") blockers.push(`${t.id}: reference not verified: ${r.text.slice(0, 70)}`);
  if (!t.claim_profile) warnings.push(`${t.id}: no claim profile yet [principle 7]`);
  if (!(t.lifecycle_stages ?? []).length) warnings.push(`${t.id}: no lifecycle_stages`);
}
for (const r of R) {
  if (!T.some((t) => (t.readiness_measures ?? []).some((x) => x.id === r.id)) && !JSON.stringify(T).includes(r.id))
    warnings.push(`${r.id} (${r.name}) is not linked from any technique`);
  if (!r.description) warnings.push(`${r.id} (${r.name}) has no description`);
}
const rel = path.resolve("firai-data", "CONTRIBUTING.md");
if (fs.existsSync(rel)) {
  const linked = new Set([...fs.readFileSync(rel, "utf8").matchAll(/`([\w.-]+\.md)`/g)].map((m) => m[1]));
  for (const f of linked) if (!fs.existsSync(path.resolve("firai-data", f))) blockers.push(`CONTRIBUTING.md links to ${f}, which does not exist`);
}

const group = (title, list) => {
  if (!list.length) return;
  console.log(`\n${title} (${list.length})`);
  for (const x of list) console.log(`  - ${x}`);
};
console.log(`FIRAI data: ${T.length} techniques, ${ecs.length} evidence classes, ${R.length} readiness measures, ${G.length} gaps`);
group("Integrity errors", errors);
group("Launch blockers", blockers);
const wl = warnings.filter((w) => !w.includes("lifecycle_stages"));
group("Warnings", wl);
const noLife = warnings.length - wl.length;
if (noLife) console.log(`\n  (${noLife} of ${T.length} techniques have no lifecycle_stages; the lifecycle filter cannot be built until they do)`);
const strict = process.argv.includes("--strict");
process.exit(errors.length || (strict && blockers.length) ? 1 : 0);
