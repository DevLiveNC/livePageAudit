import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { validateReport } from "../src/lib/validate.js";
import { SCHEMA_VERSION } from "../engine/constants.js";

function validBase(): any {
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
        timeouts: {},
        generatedAt: new Date().toISOString(),
      },
    },
    requestedUrl: "https://example.com/",
    finalUrl: "https://example.com/",
    scans: [
      { device: "mobile", viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, name: "iPhone 12" }, screenshot: { dataUrl: "data:image/png;base64,abc", width: 390, height: 844 }, scores: { performance: 90, accessibility: 90, bestPractices: 90, seo: 90 }, errors: {}, stats: {} },
    ],
    findings: [
      { id: "f1", ruleId: "color-contrast", title: "Contrast", description: "Low contrast", category: "accessibility", severity: "high", device: "mobile", viewport: { width: 390, height: 844 }, recommendation: "Fix", urlPath: "/" },
    ],
  };
}

describe("validateReport", () => {
  it("accepts valid report", () => {
    const r = validateReport(validBase());
    assert.equal(r.ok, true);
  });

  it("rejects missing schemaVersion", () => {
    const b = validBase();
    b.meta.schemaVersion = "0.0.1";
    const r = validateReport(b);
    assert.equal(r.ok, false);
    if (!r.ok) assert.ok(r.errors.some(e => e.includes("schemaVersion")));
  });

  it("rejects missing findings fields", () => {
    const b = validBase();
    b.findings[0] = { id: "x" };
    const r = validateReport(b);
    assert.equal(r.ok, false);
  });

  it("rejects invalid JSON shape", () => {
    const r = validateReport(null);
    assert.equal(r.ok, false);
  });

  it("rejects missing scans device", () => {
    const b = validBase();
    b.scans[0].device = "tablet";
    const r = validateReport(b);
    assert.equal(r.ok, false);
  });
});
