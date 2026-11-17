// Reads the firai-data git submodule (mounted at repo root as ./firai-data)
// directly, the same way atlas-website reads atlas-data from
// public/atlas-data — except we read it at *build* time (Node, in Astro's
// static-generation step) rather than shipping raw YAML to the browser.
//
// This intentionally re-implements firai-data's tools/compile.py merge logic
// in JS so firai-site's build has no Python dependency. firai-data's own CI
// (pytest) is the source of truth for data *correctness*; this file assumes
// it already passed and only does structural assembly + light sanity checks.
import fs from "node:fs";
import path from "node:path";
import glob from "fast-glob";
import yaml from "js-yaml";

const DATA_ROOT = path.resolve(process.cwd(), "firai-data", "src");

function loadYaml<T>(relPath: string): T {
  const full = path.join(DATA_ROOT, relPath);
  const text = fs.readFileSync(full, "utf-8");
  return yaml.load(text) as T;
}

function loadAllYaml<T>(pattern: string): T[] {
  const files = glob.sync(pattern, { cwd: DATA_ROOT }).sort();
  const items: T[] = [];
  for (const f of files) {
    const data = yaml.load(fs.readFileSync(path.join(DATA_ROOT, f), "utf-8"));
    if (Array.isArray(data)) items.push(...(data as T[]));
    else if (data) items.push(data as T);
  }
  return items;
}

export interface Phase {
  id: string;
  name: string;
  order: number;
  scope: string;
}

export interface EvidenceClass {
  id: string;
  name: string;
  volatility_rank: number;
  contents?: string;
  volatility_driver?: string;
}

export interface ClaimProfile {
  does_establish?: string[];
  does_not_establish?: string[];
  alternative_propositions?: string[];
  corroboration_requirements?: string[];
  quality_controls?: string[];
  stop_conditions?: string[];
}

export interface Reference {
  text: string;
  status: "active" | "verify";
}

export interface Technique {
  id: string;
  name: string;
  phase: string;
  sub_of?: string | null;
  evidence_classes: string[];
  access_capability: ("W" | "G" | "B")[];
  maturity: { base: "Established" | "Demonstrated" | "Proposed"; qualification?: string | null };
  readiness_measures?: { id: string; relationship: "required" | "enabling" | "strengthening" }[];
  description?: string | null;
  notes?: string | null;
  claim_profile?: ClaimProfile;
  references?: Reference[];
  absence_state_vocabulary?: string[];
  lifecycle_stages?: { stage: string; applicability: "applicable" | "rarely" }[];
  status: string;
}

export interface Readiness {
  id: string;
  name: string;
  type?: string;
  description?: string;
}

export interface Gap {
  id: string;
  name: string;
  home: string;
  closure_criterion: string;
}

export interface AfirmData {
  phases: Phase[];
  evidenceClasses: EvidenceClass[];
  techniques: Technique[];
  readiness: Readiness[];
  gaps: Gap[];
  counts: {
    techniques_total: number;
    techniques_parent: number;
    techniques_sub: number;
    evidence_classes: number;
    gaps: number;
    readiness_measures: number;
  };
}

let cached: AfirmData | null = null;

export function loadAfirmData(): AfirmData {
  if (cached) return cached;

  if (!fs.existsSync(DATA_ROOT)) {
    throw new Error(
      `firai-data submodule not found at ${DATA_ROOT}. Run:\n` +
        `  git submodule update --init --recursive`
    );
  }

  const phases = loadYaml<Phase[]>("phases.yaml");
  const evidenceClasses = loadYaml<EvidenceClass[]>("evidence-classes.yaml");
  const techniques = loadAllYaml<Technique>("techniques/*.yaml");
  const readiness = loadAllYaml<Readiness>("readiness/*.yaml");
  const gaps = loadAllYaml<Gap>("gaps/*.yaml");

  const parents = techniques.filter((t) => !t.sub_of);
  const subs = techniques.filter((t) => t.sub_of);

  cached = {
    phases: phases.sort((a, b) => a.order - b.order),
    evidenceClasses: evidenceClasses.sort((a, b) => a.volatility_rank - b.volatility_rank),
    techniques,
    readiness,
    gaps,
    counts: {
      techniques_total: techniques.length,
      techniques_parent: parents.length,
      techniques_sub: subs.length,
      evidence_classes: evidenceClasses.length,
      gaps: gaps.length,
      readiness_measures: readiness.length,
    },
  };
  return cached;
}

export function getTechnique(id: string): Technique | undefined {
  return loadAfirmData().techniques.find((t) => t.id === id);
}

export function getSubTechniques(id: string): Technique[] {
  return loadAfirmData().techniques.filter((t) => t.sub_of === id);
}

export function getPhase(id: string): Phase | undefined {
  return loadAfirmData().phases.find((p) => p.id === id);
}

export function getEvidenceClass(id: string): EvidenceClass | undefined {
  return loadAfirmData().evidenceClasses.find((ec) => ec.id === id);
}

// A technique is a "flagship" page once it carries real narrative content
// (description), not just bare metadata — used purely to style these pages
// with more emphasis, not to gate whether they get built (every technique
// gets a page).
export function isFlagship(t: Technique): boolean {
  return !!t.description && t.description.trim().length > 0;
}

// Matrix cell membership: a technique renders in every (evidence class x
// phase) cell it directly consumes/produces. Cross-cutting techniques carry
// a phase ID (e.g. "P04") instead of EC IDs in evidence_classes, and render
// in every evidence-class row of that phase (matches MITRE ATT&CK/ATLAS,
// where broadly-applicable techniques just appear in every relevant column
// cell rather than a separate band).
export function matrixCell(ecId: string, phaseId: string): Technique[] {
  return loadAfirmData().techniques.filter(
    (t) =>
      t.phase === phaseId &&
      (t.evidence_classes.includes(ecId) || t.evidence_classes.includes(phaseId))
  );
}

// ---------------------------------------------------------------------------
// Presentation helpers shared by the pages. These encode display rules only;
// they never change what the data says.
// ---------------------------------------------------------------------------

export type Maturity = Technique["maturity"]["base"];
export const MATURITY_LEVELS: Maturity[] = ["Established", "Demonstrated", "Proposed"];

export const MATURITY_TEXT: Record<Maturity, string> = {
  Established: "Long, verified track record. The mechanics are well tested.",
  Demonstrated: "Shown in practice or research, but not yet independently validated for forensic use.",
  Proposed: "Reasoned but unvalidated. The community is invited to test it. Ambiguous cases default here.",
};

export const ACCESS_TIERS = [
  { code: "W", name: "White-box" },
  { code: "G", name: "Grey-box" },
  { code: "B", name: "Black-box" },
] as const;

const ACCESS_NA = "not applicable (produces the access determination or ranges over all components)";

/** Site-relative URL for a page, with the trailing slash Astro's directory build uses. */
export function url(path = ""): string {
  const clean = path.replace(/^\/+|\/+$/g, "");
  return clean ? `/${clean}/` : "/";
}
export const techniqueUrl = (id: string) => url(`techniques/${id}`);

export const REPO = "https://github.com/CyberScienceLab/FIRAI-Data";
export const correctionUrl = (id: string) =>
  `${REPO}/issues/new?template=data-correction.yml&title=${encodeURIComponent(`[${id}] `)}`;
export const sourceUrl = (t: Technique) => `${REPO}/blob/main/src/techniques/${t.phase}.yaml`;

/** Phase-wide techniques list their phase ID instead of evidence-class IDs. */
export function isWholePhase(t: Technique): boolean {
  return t.evidence_classes.includes(t.phase);
}

/** Evidence classes a technique works on directly (empty for phase-wide techniques). */
export function techniqueEcs(t: Technique): string[] {
  return t.evidence_classes.filter((id) => id.startsWith("EC"));
}

export interface Footprint {
  on: boolean[];
  label: string;
  count: string;
}
export function footprint(t: Technique): Footprint {
  const { evidenceClasses } = loadAfirmData();
  const whole = isWholePhase(t);
  const ecs = techniqueEcs(t);
  const on = evidenceClasses.map((ec) => whole || ecs.includes(ec.id));
  const all = on.every(Boolean);
  const label = all
    ? "Evidence footprint: all seven evidence classes"
    : "Evidence footprint: " +
      evidenceClasses.filter((_, i) => on[i]).map((ec) => `${ec.id} ${ec.name}`).join(", ");
  const count = whole ? "Whole phase" : `${on.filter(Boolean).length} of ${evidenceClasses.length} classes`;
  return { on, label, count };
}

export interface AccessView {
  on: boolean[];
  label: string;
  text: string;
  data: string;
}
export function accessView(t: Technique): AccessView {
  const codes = t.access_capability ?? [];
  const on = ACCESS_TIERS.map((a) => codes.includes(a.code));
  if (!codes.length) {
    return { on, label: `Access: ${ACCESS_NA}`, text: "Not tier-specific", data: "none" };
  }
  const names = ACCESS_TIERS.filter((a) => codes.includes(a.code)).map((a) => a.name).join(", ");
  return { on, label: `Access: ${names}`, text: names, data: codes.join(" ") };
}

/** Lower-cased text the matrix filter searches. */
export function filterText(t: Technique): string {
  return `${t.id} ${t.name} ${t.notes ?? t.description ?? ""}`.toLowerCase();
}

/** Top-level techniques of a phase, in data order. */
export function phaseParents(phaseId: string): Technique[] {
  return loadAfirmData().techniques.filter((t) => t.phase === phaseId && !t.sub_of);
}

/** Techniques (parents and their subs, in data order) that work directly on an evidence class in a phase. */
export function ecPhaseTechniques(ecId: string, phaseId: string): Technique[] {
  return loadAfirmData().techniques.filter(
    (t) => t.phase === phaseId && !isWholePhase(t) && t.evidence_classes.includes(ecId)
  );
}

export function wholePhaseTechniques(phaseId: string): Technique[] {
  return loadAfirmData().techniques.filter((t) => t.phase === phaseId && isWholePhase(t));
}

/** Number of technique records (parents and subs) that list an evidence class. */
export function ecTechniqueCount(ecId: string): number {
  return loadAfirmData().techniques.filter((t) => t.evidence_classes.includes(ecId)).length;
}

/** Previous and next technique in data order, for the technique pager. */
export function adjacent(id: string): { prev?: Technique; next?: Technique } {
  const list = loadAfirmData().techniques;
  const i = list.findIndex((t) => t.id === id);
  return { prev: list[i - 1], next: list[i + 1] };
}

/** Phases a gap's `home` touches ("P02/P04 x EC03", "P02-P04"); empty when framework-wide. */
export function gapPhases(g: Gap): string[] {
  const ids = new Set<string>();
  for (const [, a, b] of g.home.matchAll(/P0(\d)\s*-\s*P0(\d)/g)) {
    for (let n = Number(a); n <= Number(b); n++) ids.add(`P0${n}`);
  }
  for (const [m] of g.home.matchAll(/P0\d/g)) ids.add(m);
  return [...ids].sort();
}
export const isFrameworkWide = (g: Gap) => /framework-wide/i.test(g.home);

const mentions = (text: string | null | undefined, id: string) =>
  !!text && new RegExp(`\\b${id}\\b`).test(text);

/** Techniques and readiness measures whose text names the gap. */
export function gapRelated(g: Gap): { techniques: Technique[]; readiness: Readiness[] } {
  const { techniques, readiness } = loadAfirmData();
  return {
    techniques: techniques.filter((t) => mentions(t.notes, g.id) || mentions(t.description, g.id)),
    readiness: readiness.filter((r) => mentions(r.description, g.id)),
  };
}

/** Gaps a readiness measure's description says it addresses. */
export function readinessGaps(r: Readiness): Gap[] {
  return loadAfirmData().gaps.filter((g) => mentions(r.description, g.id));
}

/** Techniques that link a readiness measure, with the stated relationship. */
export function readinessSupports(r: Readiness): { technique: Technique; relationship: string }[] {
  return loadAfirmData().techniques.flatMap((t) =>
    (t.readiness_measures ?? [])
      .filter((rm) => rm.id === r.id)
      .map((rm) => ({ technique: t, relationship: rm.relationship }))
  );
}

export const READINESS_TYPE_LABEL: Record<string, string> = {
  strengthen: "Strengthens an existing control",
  new: "Introduces a new control",
};

/** Splits notes/description into blocks: a blank line starts a block; a multi-line block is a list. */
export function toBlocks(text?: string | null): string[][] {
  if (!text) return [];
  return text
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
}

/** AI lifecycle stages, exactly as named in NIST AI 100-1 (AI RMF 1.0), Figure 3, in lifecycle order. */
export const LIFECYCLE_STAGES = [
  "Plan and Design",
  "Collect and Process Data",
  "Build and Use Model",
  "Verify and Validate",
  "Deploy and Use",
  "Operate and Monitor",
  "Use or Impacted by",
] as const;

export type LifecycleLevel = "applicable" | "rarely" | "none";

/** Every NIST stage with this technique's applicability ("none" when the stage is not mapped). */
export function lifecycleView(t: Technique): { stage: string; level: LifecycleLevel }[] {
  const byStage = new Map((t.lifecycle_stages ?? []).map((s) => [s.stage, s.applicability]));
  return LIFECYCLE_STAGES.map((stage) => ({ stage, level: byStage.get(stage) ?? "none" }));
}

export const LIFECYCLE_TEXT: Record<Exclude<LifecycleLevel, "none">, string> = {
  applicable: "The evidence this technique needs can ordinarily be generated, retained or accessed in this stage.",
  rarely: "The evidence may be available, but only under atypical retention, access or architectural conditions.",
};

/** Compact index for the header search box. */
export function searchIndex() {
  return loadAfirmData().techniques.map((t) => ({
    id: t.id,
    n: t.name,
    p: t.phase,
    m: t.maturity.base,
    s: t.sub_of ?? "",
    k: [t.notes, t.description].filter(Boolean).join(" ").slice(0, 400),
  }));
}
