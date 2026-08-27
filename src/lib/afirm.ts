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

// Matrix cell membership (Principle 4): a technique renders in every
// (evidence class x phase) cell it directly consumes/produces. Cross-cutting
// techniques carry a phase ID (e.g. "P04") instead of EC IDs in
// evidence_classes and render as a phase band, not duplicated into every row.
export function matrixCell(ecId: string, phaseId: string): Technique[] {
  return loadAfirmData().techniques.filter(
    (t) => t.phase === phaseId && t.evidence_classes.includes(ecId)
  );
}

export function phaseBandTechniques(phaseId: string): Technique[] {
  return loadAfirmData().techniques.filter(
    (t) => t.phase === phaseId && t.evidence_classes.includes(phaseId)
  );
}
