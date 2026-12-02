// JSON-LD structured data (schema.org) for search engines.
// See https://developers.google.com/search/docs/appearance/structured-data
// Everything here is derived from firai-data, like the rest of the site.
import fs from "node:fs";
import path from "node:path";
import { DATA_REPO, FIRAI_VERSION, type Technique } from "./firai";

export const SITE = "https://firai.cybersciencelab.com";
const abs = (p: string) => new URL(p, SITE).href;

export const ORG = {
  "@type": "Organization",
  "@id": `${SITE}/#org`,
  name: "Cyber Science Lab, University of Guelph",
  url: SITE,
  parentOrganization: { "@type": "CollegeOrUniversity", name: "University of Guelph" },
};
const LICENSE = "https://creativecommons.org/licenses/by/4.0/";
const DESCRIPTION =
  "FIRAI, the Forensic Investigation Reference for AI, is an open knowledge base of techniques for post-incident forensic investigation of AI systems. Each technique records its forensic phase, evidence classes, access requirements, maturity grade, AI lifecycle stages and checked references.";

// Release date from the data's CHANGELOG ("## [0.1.0] - 2026-11-30"), if it is dated yet.
function releaseDate(): string | undefined {
  try {
    const log = fs.readFileSync(path.resolve("firai-data/CHANGELOG.md"), "utf8");
    const esc = FIRAI_VERSION.replace(/\./g, "\\.");
    return log.match(new RegExp(`^## \\[${esc}\\] - (\\d{4}-\\d{2}-\\d{2})`, "m"))?.[1];
  } catch {
    return undefined;
  }
}

export function websiteLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE}/#website`,
    name: "FIRAI",
    alternateName: "Forensic Investigation Reference for AI",
    url: `${SITE}/`,
    inLanguage: "en",
    publisher: ORG,
  };
}

export function datasetLd(counts: { techniques: number }) {
  const published = releaseDate();
  return {
    "@context": "https://schema.org",
    "@type": "Dataset",
    "@id": `${SITE}/#dataset`,
    name: "FIRAI: Forensic Investigation Reference for AI",
    description: DESCRIPTION,
    url: `${SITE}/`,
    sameAs: DATA_REPO,
    version: FIRAI_VERSION,
    ...(published ? { datePublished: published } : {}),
    license: LICENSE,
    isAccessibleForFree: true,
    inLanguage: "en",
    creator: ORG,
    publisher: ORG,
    keywords: [
      "AI forensics", "digital forensics", "incident response", "AI incidents",
      "machine learning", "forensic investigation", "evidence", "NIST AI RMF",
    ],
    variableMeasured: `${counts.techniques} techniques with phase, evidence classes, access capability, maturity grade, lifecycle stages and references`,
  };
}

export function techniqueLd(t: Technique, description: string, crumbs: { label: string; href?: string }[]) {
  const url = abs(`/techniques/${t.id}/`);
  return [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      "@id": `${url}#article`,
      headline: `${t.id} ${t.name}`,
      name: t.name,
      identifier: t.id,
      description,
      url,
      inLanguage: "en",
      license: LICENSE,
      isPartOf: { "@id": `${SITE}/#dataset` },
      publisher: ORG,
      about: `${t.maturity.base} technique for forensic investigation of AI systems`,
    },
    breadcrumbLd([...crumbs.slice(0, -1), { label: `${t.id} ${t.name}`, href: `/techniques/${t.id}/` }]),
  ];
}

// Breadcrumb items need a page URL; fragments (e.g. /techniques/#P01) are kept as given.
export function breadcrumbLd(crumbs: { label: string; href?: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs
      .filter((c) => c.href)
      .map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: abs(c.href!) })),
  };
}

export function glossaryLd(terms: { name: string; description: string; id: string }[]) {
  const url = abs("/glossary/");
  return {
    "@context": "https://schema.org",
    "@type": "DefinedTermSet",
    "@id": `${url}#terms`,
    name: "FIRAI glossary",
    url,
    inLanguage: "en",
    hasDefinedTerm: terms.map((t) => ({
      "@type": "DefinedTerm",
      name: t.name,
      description: t.description,
      url: `${url}#${t.id}`,
      inDefinedTermSet: `${url}#terms`,
    })),
  };
}

// Serialise for a <script type="application/ld+json">, escaping "<" so no
// text in the data can close the script tag early.
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
