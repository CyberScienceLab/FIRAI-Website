// Reads the firai-data git submodule (./firai-data) at build time and
// assembles it the same way firai-data/tools/compile.py does. firai-data's
// own CI (pytest) is the source of truth for data correctness; this module
// only does structural assembly plus the derived views the site needs.
// The site holds no editorial content about techniques: every fact rendered
// on a technique, evidence, readiness or gap page comes from these records.
import fs from "node:fs";
import path from "node:path";
import glob from "fast-glob";
import yaml from "js-yaml";

const DATA_ROOT = path.resolve(process.cwd(), "firai-data", "src");
export const DATA_REPO = "https://github.com/CyberScienceLab/FIRAI-Data";

// Release version: firai-data/VERSION is the single source (MAJOR.MINOR.PATCH).
// FIRAI_RELEASE is the short form shown in the UI, e.g. "0.1".
export const FIRAI_VERSION = fs
  .readFileSync(path.resolve(process.cwd(), "firai-data", "VERSION"), "utf-8")
  .trim();
export const FIRAI_RELEASE = FIRAI_VERSION.split(".").slice(0, 2).join(".");

export type Access = "W" | "G" | "B";
export type MaturityBase = "Established" | "Demonstrated" | "Proposed";

export interface Phase { id: string; name: string; order: number; scope: string }
export interface EvidenceClass {
  id: string; name: string; volatility_rank: number;
  contents?: string; volatility_driver?: string;
}
export interface ClaimProfile {
  does_establish?: string[]; does_not_establish?: string[];
  alternative_propositions?: string[]; corroboration_requirements?: string[];
  quality_controls?: string[]; stop_conditions?: string[];
}
export interface Reference { text: string; status: "active" | "verify" }
export interface ReadinessLink { id: string; relationship: "required" | "enabling" | "strengthening" }
export interface Technique {
  id: string; name: string; phase: string; sub_of?: string | null;
  evidence_classes: string[]; access_capability: Access[];
  maturity: { base: MaturityBase; qualification?: string | null };
  readiness_measures?: ReadinessLink[];
  description?: string | null; notes?: string | null;
  claim_profile?: ClaimProfile; references?: Reference[];
  lifecycle_stages?: LifecycleEntry[]; classical_ancestry?: string | null;
  absence_state_vocabulary?: string[];
  status: string;
}
export interface LifecycleEntry { stage: string; applicability: "applicable" | "rarely" }
export interface MaturityGrade {
  id: MaturityBase; order: number; meaning: string;
  daubert_alignment: string; canada_alignment: string; references?: Reference[];
}
export interface Readiness { id: string; name: string; type?: string; description?: string }
export interface Gap { id: string; name: string; home: string; closure_criterion: string; status?: string }

export interface FiraiData {
  maturity: MaturityGrade[];
  phases: Phase[]; evidenceClasses: EvidenceClass[]; techniques: Technique[];
  readiness: Readiness[]; gaps: Gap[];
  counts: { techniques_total: number; techniques_parent: number; techniques_sub: number;
    evidence_classes: number; gaps: number; readiness_measures: number };
}

function loadYaml<T>(rel: string): T {
  return yaml.load(fs.readFileSync(path.join(DATA_ROOT, rel), "utf-8")) as T;
}
function loadAll<T>(pattern: string): T[] {
  const out: T[] = [];
  for (const f of glob.sync(pattern, { cwd: DATA_ROOT }).sort()) {
    const d = yaml.load(fs.readFileSync(path.join(DATA_ROOT, f), "utf-8"));
    if (Array.isArray(d)) out.push(...(d as T[])); else if (d) out.push(d as T);
  }
  return out;
}

let cached: FiraiData | null = null;
export function loadData(): FiraiData {
  if (cached) return cached;
  if (!fs.existsSync(DATA_ROOT)) {
    throw new Error(`firai-data submodule not found at ${DATA_ROOT}. Run: git submodule update --init --recursive`);
  }
  const maturity = loadYaml<MaturityGrade[]>("maturity.yaml").sort((a, b) => a.order - b.order);
  const phases = loadYaml<Phase[]>("phases.yaml").sort((a, b) => a.order - b.order);
  const evidenceClasses = loadYaml<EvidenceClass[]>("evidence-classes.yaml").sort((a, b) => a.volatility_rank - b.volatility_rank);
  const techniques = loadAll<Technique>("techniques/*.yaml");
  const readiness = loadAll<Readiness>("readiness/*.yaml");
  const gaps = loadAll<Gap>("gaps/*.yaml");
  cached = {
    maturity, phases, evidenceClasses, techniques, readiness, gaps,
    counts: {
      techniques_total: techniques.length,
      techniques_parent: techniques.filter((t) => !t.sub_of).length,
      techniques_sub: techniques.filter((t) => t.sub_of).length,
      evidence_classes: evidenceClasses.length,
      gaps: gaps.length,
      readiness_measures: readiness.length,
    },
  };
  return cached;
}

// ---------------------------------------------------------------- lookups
export const getTechnique = (id: string) => loadData().techniques.find((t) => t.id === id);
export const getPhase = (id: string) => loadData().phases.find((p) => p.id === id);
export const getEvidenceClass = (id: string) => loadData().evidenceClasses.find((e) => e.id === id);
export const getReadiness = (id: string) => loadData().readiness.find((r) => r.id === id);
export const getSubTechniques = (id: string) => loadData().techniques.filter((t) => t.sub_of === id);
export const parentsInPhase = (phaseId: string) =>
  loadData().techniques.filter((t) => t.phase === phaseId && !t.sub_of);

// A technique whose evidence_classes holds its own phase ID ranges over the
// whole phase (Principle 4). It renders once, as a phase band, never copied
// into every evidence-class row.
export const isPhaseBand = (t: Technique) => t.evidence_classes.includes(t.phase);

// The concrete evidence classes a technique touches; a phase band touches all.
export function footprint(t: Technique): Set<string> {
  const ecs = loadData().evidenceClasses.map((e) => e.id);
  if (isPhaseBand(t)) return new Set(ecs);
  return new Set(t.evidence_classes.filter((id) => ecs.includes(id)));
}

// Matrix cell: techniques directly tied to (evidence class, phase). Phase
// bands are excluded here and shown in the band row instead.
export const matrixCell = (ecId: string, phaseId: string) =>
  loadData().techniques.filter((t) => t.phase === phaseId && !isPhaseBand(t) && t.evidence_classes.includes(ecId));
export const phaseBands = (phaseId: string) =>
  loadData().techniques.filter((t) => t.phase === phaseId && isPhaseBand(t));

export const hasClaimProfile = (t: Technique) =>
  !!t.claim_profile && !!(t.claim_profile.does_establish?.length || t.claim_profile.does_not_establish?.length);

// ---------------------------------------------------------------- gaps
// GAP `home` is free text in the data (e.g. "P04 x black-box",
// "P02/P04 x EC03", "P03 phase-wide", "P02-P04", "framework-wide").
// We read phase references out of it, expanding ranges like P02-P04.
export function gapPhases(g: Gap): string[] {
  const all = loadData().phases.map((p) => p.id);
  if (/framework-wide/i.test(g.home)) return [];
  const found = new Set<string>();
  for (const m of g.home.matchAll(/P0(\d)\s*-\s*P0(\d)/g)) {
    for (let i = Number(m[1]); i <= Number(m[2]); i++) found.add(`P0${i}`);
  }
  for (const m of g.home.matchAll(/P0\d/g)) found.add(m[0]);
  return all.filter((p) => found.has(p));
}
export const isFrameworkWide = (g: Gap) => /framework-wide/i.test(g.home);
export const gapsForPhase = (phaseId: string) => loadData().gaps.filter((g) => gapPhases(g).includes(phaseId));

// Records whose prose mentions an ID (technique notes/descriptions, readiness
// descriptions). Used for the "mentioned by" links on gap and readiness pages.
function textOf(o: unknown): string { return JSON.stringify(o ?? ""); }
export const mentions = (id: string) => {
  const re = new RegExp(`\\b${id.replace(".", "\\.")}\\b`);
  const d = loadData();
  return {
    techniques: d.techniques.filter((t) => re.test(textOf([t.notes, t.description, t.claim_profile, t.maturity.qualification]))),
    readiness: d.readiness.filter((r) => re.test(textOf(r.description))),
    gaps: d.gaps.filter((g) => re.test(textOf([g.home, g.closure_criterion]))),
  };
};
export const techniquesUsingReadiness = (rid: string) =>
  loadData().techniques
    .filter((t) => t.readiness_measures?.some((r) => r.id === rid))
    .map((t) => ({ t, relationship: t.readiness_measures!.find((r) => r.id === rid)!.relationship }));

// ---------------------------------------------------------------- navigation
export function phaseSequence(): Technique[] {
  const d = loadData();
  const out: Technique[] = [];
  for (const p of d.phases) for (const t of parentsInPhase(p.id)) { out.push(t, ...getSubTechniques(t.id)); }
  return out;
}
export function neighbours(id: string) {
  const seq = phaseSequence();
  const i = seq.findIndex((t) => t.id === id);
  return { prev: i > 0 ? seq[i - 1] : null, next: i >= 0 && i < seq.length - 1 ? seq[i + 1] : null };
}

export function sourceFile(t: Technique) {
  return `${DATA_REPO}/blob/main/src/techniques/${t.phase}.yaml`;
}
export const correctionUrl = (subject: string) =>
  `${DATA_REPO}/issues/new?template=data-correction.yml&title=${encodeURIComponent(`[${subject}] `)}`;
// Opens the claim profile form with the technique ID already filled in.
export const claimProfileUrl = (id: string) =>
  `${DATA_REPO}/issues/new?template=claim-profile.yml&title=${encodeURIComponent(`[Claim profile] ${id}`)}&record=${encodeURIComponent(id)}`;

// ---------------------------------------------------------------- display
export const ACCESS_LABEL: Record<Access, string> = { W: "White-box", G: "Grey-box", B: "Black-box" };
// The maturity scale's wording lives in firai-data/src/maturity.yaml, not in
// the site: grade meanings are read from there.
export const MATURITY_MEANING = Object.fromEntries(
  loadData().maturity.map((m) => [m.id, m.meaning])
) as Record<MaturityBase, string>;

// AI lifecycle stages, exactly as named in NIST AI 100-1 (AI RMF 1.0), Figure 3.
export const LIFECYCLE_STAGES = [
  "Plan and Design", "Collect and Process Data", "Build and Use Model", "Verify and Validate",
  "Deploy and Use", "Operate and Monitor", "Use or Impacted by",
] as const;
export type LifecycleLevel = "applicable" | "rarely" | "none";
/** Every NIST stage with this technique's applicability ("none" when not mapped). */
export function lifecycleView(t: Technique): { stage: string; level: LifecycleLevel }[] {
  const byStage = new Map((t.lifecycle_stages ?? []).map((s) => [s.stage, s.applicability]));
  return LIFECYCLE_STAGES.map((stage) => ({ stage, level: byStage.get(stage) ?? "none" }));
}
export const LIFECYCLE_TEXT: Record<Exclude<LifecycleLevel, "none">, string> = {
  applicable: "The evidence this technique needs can ordinarily be generated, retained or accessed in this stage.",
  rarely: "The evidence may be available, but only under atypical retention, access or architectural conditions.",
};

// Text blocks: a blank line starts a block; a multi-line block is a list.
export function toBlocks(text?: string | null): string[][] {
  if (!text) return [];
  return text.split(/\n\s*\n/)
    .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((l) => l.length > 0);
}

// Compact client-side search index (inlined once per page by the layout).
export function searchIndex() {
  const d = loadData();
  return d.techniques.map((t) => ({
    id: t.id, n: t.name, p: t.phase, m: t.maturity.base, s: t.sub_of ?? "",
    k: [t.notes, t.description].filter(Boolean).join(" ").slice(0, 400),
  }));
}
