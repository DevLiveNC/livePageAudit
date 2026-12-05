import { SCHEMA_VERSION } from "../../engine/constants.js";
import type { Report } from "../../engine/schema.js";

export type ValidationResult = { ok: true; report: Report } | { ok: false; errors: string[] };

export function validateReport(input: unknown): ValidationResult {
  const errors: string[] = [];
  if (!input || typeof input !== "object") {
    return { ok: false, errors: ["Report must be a JSON object"] };
  }
  const r = input as any;
  if (!r.meta || typeof r.meta !== "object") errors.push("Missing meta");
  else {
    if (r.meta.schemaVersion !== SCHEMA_VERSION) errors.push(`Unsupported schemaVersion: ${r.meta.schemaVersion} (expected ${SCHEMA_VERSION})`);
    if (!r.meta.generatedAt) errors.push("Missing meta.generatedAt");
    if (!r.meta.conditions) errors.push("Missing meta.conditions");
  }
  if (typeof r.requestedUrl !== "string") errors.push("Missing requestedUrl");
  if (typeof r.finalUrl !== "string") errors.push("Missing finalUrl");
  if (!Array.isArray(r.scans)) errors.push("Missing scans[]");
  else {
    for (let i = 0; i < r.scans.length; i++) {
      const s = r.scans[i];
      if (!s.device || !["mobile", "desktop"].includes(s.device)) errors.push(`scans[${i}].device invalid`);
      if (!s.viewport || typeof s.viewport.width !== "number") errors.push(`scans[${i}].viewport invalid`);
      if (s.scores && typeof s.scores !== "object") errors.push(`scans[${i}].scores invalid`);
      if (s.screenshot && typeof s.screenshot.dataUrl !== "string") errors.push(`scans[${i}].screenshot.dataUrl invalid`);
    }
  }
  if (!Array.isArray(r.findings)) errors.push("Missing findings[]");
  else {
    for (let i = 0; i < r.findings.length; i++) {
      const f = r.findings[i];
      if (!f.id) errors.push(`findings[${i}].id missing`);
      if (!f.ruleId) errors.push(`findings[${i}].ruleId missing`);
      if (!f.title) errors.push(`findings[${i}].title missing`);
      if (!f.category) errors.push(`findings[${i}].category missing`);
      if (!f.severity) errors.push(`findings[${i}].severity missing`);
      if (!f.device) errors.push(`findings[${i}].device missing`);
      if (!f.recommendation) errors.push(`findings[${i}].recommendation missing`);
    }
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, report: r as Report };
}
