import type { Report, Finding } from "../../engine/schema.js";

export type FindingState = "new" | "fixed" | "ongoing";

export interface ComparedFinding {
  key: string;
  finding: Finding;
  state: FindingState;
  counterpart?: Finding;
}

export interface CompareResult {
  newFindings: ComparedFinding[];
  fixedFindings: ComparedFinding[];
  ongoing: Array<{ before: Finding; after: Finding; key: string }>;
  scoreDeltas: { device: string; performance: number | null; accessibility: number | null; bestPractices: number | null; seo: number | null }[];
  conditionsMismatch: boolean;
  conditionDetails: string[];
}

function findingKey(f: Finding): string {
  // Match by URL path, rule id, device, and element id when possible
  const path = f.urlPath || "/";
  const elem = f.elementId || f.selector || "";
  return `${path}|${f.ruleId}|${f.device}|${elem}`.toLowerCase();
}

export function compareReports(before: Report, after: Report): CompareResult {
  const beforeMap = new Map<string, Finding>();
  const afterMap = new Map<string, Finding>();

  for (const f of before.findings) beforeMap.set(findingKey(f), f);
  for (const f of after.findings) afterMap.set(findingKey(f), f);

  const newFindings: ComparedFinding[] = [];
  const fixedFindings: ComparedFinding[] = [];
  const ongoing: Array<{ before: Finding; after: Finding; key: string }> = [];

  for (const [k, f] of afterMap) {
    if (!beforeMap.has(k)) newFindings.push({ key: k, finding: f, state: "new" });
    else ongoing.push({ before: beforeMap.get(k)!, after: f, key: k });
  }
  for (const [k, f] of beforeMap) {
    if (!afterMap.has(k)) fixedFindings.push({ key: k, finding: f, state: "fixed", counterpart: undefined });
  }

  // Score deltas per device
  const scoreDeltas: CompareResult["scoreDeltas"] = [];
  const devices = new Set([...before.scans.map(s => s.device), ...after.scans.map(s => s.device)]);
  for (const d of devices) {
    const b = before.scans.find(s => s.device === d);
    const a = after.scans.find(s => s.device === d);
    if (b && a && b.scores && a.scores) {
      const delta = (afterVal: number | null, beforeVal: number | null) => (afterVal !== null && beforeVal !== null ? afterVal - beforeVal : null);
      scoreDeltas.push({
        device: d,
        performance: delta(a.scores.performance, b.scores.performance),
        accessibility: delta(a.scores.accessibility, b.scores.accessibility),
        bestPractices: delta(a.scores.bestPractices, b.scores.bestPractices),
        seo: delta(a.scores.seo, b.scores.seo),
      });
    }
  }

  // Conditions mismatch
  const conditionDetails: string[] = [];
  const bCond = before.meta.conditions;
  const aCond = after.meta.conditions;
  let mismatch = false;
  if (bCond.viewports.mobile.width !== aCond.viewports.mobile.width || bCond.viewports.desktop.width !== aCond.viewports.desktop.width) {
    mismatch = true;
    conditionDetails.push("Viewport sizes differ");
  }
  if (bCond.lighthouseVersion !== aCond.lighthouseVersion) {
    mismatch = true;
    conditionDetails.push(`Lighthouse v${bCond.lighthouseVersion} → v${aCond.lighthouseVersion}`);
  }
  if (bCond.url !== aCond.url && before.requestedUrl !== after.requestedUrl) {
    // Different URL is okay but note
    conditionDetails.push("Scanned URLs differ");
  }

  return { newFindings, fixedFindings, ongoing, scoreDeltas, conditionsMismatch: mismatch, conditionDetails };
}
