import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { compareReports } from "../src/lib/compare.js";
import type { Report } from "../engine/schema.js";
import { SCHEMA_VERSION } from "../engine/constants.js";

function makeReport(findings: any[], scans: any[] = [], conditionsPatch: any = {}): Report {
  return {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      generatedAt: new Date().toISOString(),
      engineVersion: "1.0.0",
      conditions: {
        url: "https://example.com/",
        viewports: {
          mobile: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, name: "iPhone 12" },
          desktop: { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, name: "Desktop 1280" },
        },
        lighthouseVersion: "12.0.0",
        axeVersion: "4.10.0",
        engineVersion: "1.0.0",
        timeouts: { navigation: 15000, lighthouse: 45000, axe: 15000, overflow: 5000, links: 10000 },
        generatedAt: new Date().toISOString(),
        ...conditionsPatch,
      },
    },
    requestedUrl: "https://example.com/",
    finalUrl: "https://example.com/",
    scans: scans.length ? scans : [
      { device: "mobile", viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, name: "iPhone 12" }, screenshot: null, scores: { performance: 80, accessibility: 90, bestPractices: 100, seo: 90 }, errors: {}, stats: {} },
      { device: "desktop", viewport: { width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, name: "Desktop 1280" }, screenshot: null, scores: { performance: 90, accessibility: 90, bestPractices: 100, seo: 95 }, errors: {}, stats: {} },
    ] as any,
    findings,
  } as any;
}

describe("compareReports", () => {
  it("matches by path+rule+device+element", () => {
    const f1 = { id: "a", ruleId: "color-contrast", device: "mobile", urlPath: "/", elementId: "#foo", selector: "#foo", title: "t", description: "d", category: "accessibility", severity: "high", viewport: { width: 390, height: 844 }, recommendation: "fix" };
    const f2 = { id: "b", ruleId: "color-contrast", device: "mobile", urlPath: "/", elementId: "#foo", selector: "#foo", title: "t", description: "d", category: "accessibility", severity: "high", viewport: { width: 390, height: 844 }, recommendation: "fix" };
    const before = makeReport([f1]);
    const after = makeReport([f2]);
    const res = compareReports(before, after);
    assert.equal(res.ongoing.length, 1);
    assert.equal(res.newFindings.length, 0);
    assert.equal(res.fixedFindings.length, 0);
  });

  it("detects new and fixed", () => {
    const fOld = { id: "old", ruleId: "mobile-overflow", device: "mobile", urlPath: "/", selector: ".btn", title: "t", description: "d", category: "visual", severity: "high", viewport: { width: 390, height: 844 }, recommendation: "fix" };
    const fNew = { id: "new", ruleId: "broken-internal-link-404", device: "desktop", urlPath: "/", selector: "a", title: "t", description: "d", category: "links", severity: "high", viewport: { width: 1280, height: 800 }, recommendation: "fix" };
    const before = makeReport([fOld]);
    const after = makeReport([fNew]);
    const res = compareReports(before, after);
    assert.equal(res.fixedFindings.length, 1);
    assert.equal(res.newFindings.length, 1);
    assert.equal(res.ongoing.length, 0);
  });

  it("flags conditions mismatch", () => {
    const before = makeReport([], undefined, { lighthouseVersion: "11.0.0" });
    const after = makeReport([], undefined, { lighthouseVersion: "12.0.0" });
    const res = compareReports(before, after);
    assert.equal(res.conditionsMismatch, true);
    assert.ok(res.conditionDetails.some(d => d.includes("Lighthouse")));
  });

  it("computes score deltas", () => {
    const before = makeReport([], [
      { device: "mobile", viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, name: "iPhone 12" }, screenshot: null, scores: { performance: 70, accessibility: 80, bestPractices: 90, seo: 80 }, errors: {}, stats: {} },
    ] as any);
    const after = makeReport([], [
      { device: "mobile", viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, name: "iPhone 12" }, screenshot: null, scores: { performance: 90, accessibility: 80, bestPractices: 90, seo: 85 }, errors: {}, stats: {} },
    ] as any);
    const res = compareReports(before, after);
    assert.equal(res.scoreDeltas[0].performance, 20);
    assert.equal(res.scoreDeltas[0].seo, 5);
  });
});
