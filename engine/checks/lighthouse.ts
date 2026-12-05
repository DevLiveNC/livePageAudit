import type { DeviceScan } from "../schema.js";

let lighthouseModule: any = null;
async function getLighthouse() {
  if (lighthouseModule) return lighthouseModule;
  // Lighthouse is CJS, import dynamically
  // @ts-ignore
  lighthouseModule = (await import("lighthouse")).default || (await import("lighthouse"));
  return lighthouseModule;
}

export async function runLighthouse(url: string, device: "mobile" | "desktop", chromePort: number, executablePath?: string): Promise<{ scores: NonNullable<DeviceScan["scores"]>; raw?: any; error?: string }> {
  try {
    const lh = await getLighthouse();
    const flags: any = {
      port: chromePort,
      onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      formFactor: device === "mobile" ? "mobile" : "desktop",
      screenEmulation: device === "mobile" ? { mobile: true, width: 390, height: 844, deviceScaleFactor: 2, disabled: false } : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
      throttlingMethod: "simulate",
      // Use lab data, no need for full gather with same browser
    };
    // Lighthouse will connect to existing chrome via port; no need for executablePath here

    // Support both Lighthouse 12+ API
    const config: any = undefined;

    const result = await lh(url, flags, config);
    if (!result || !result.lhr) throw new Error("Lighthouse returned no LHR");

    const cats = result.lhr.categories;
    const scores = {
      performance: Math.round((cats.performance?.score ?? 0) * 100),
      accessibility: Math.round((cats.accessibility?.score ?? 0) * 100),
      bestPractices: Math.round((cats["best-practices"]?.score ?? 0) * 100),
      seo: Math.round((cats.seo?.score ?? 0) * 100),
    };

    return { scores, raw: { audits: result.lhr.audits, categories: cats } };
  } catch (e: any) {
    return {
      scores: { performance: null, accessibility: null, bestPractices: null, seo: null } as any,
      error: String(e?.message || e),
    };
  }
}

export function createLighthouseFindings(lhrAudits: any, device: "mobile" | "desktop", viewport: { width:number; height:number }, urlPath: string): any[] {
  // Convert notable lighthouse audits to findings for the dashboard's list
  // Only include failing audits that are actionable
  const findings: any[] = [];
  if (!lhrAudits) return findings;
  const interesting = [
    "image-optimization",
    "render-blocking-resources",
    "unsized-images",
    "offscreen-images",
    "largest-contentful-paint",
    "cumulative-layout-shift",
    "server-response-time",
    "document-title",
    "meta-description",
    "http-status-code",
    "crawlable-anchors",
    "is-crawlable",
    "image-alt",
    "label",
    "color-contrast",
    "heading-order",
  ];
  for (const id of interesting) {
    const a = lhrAudits[id];
    if (!a) continue;
    if (a.score !== null && a.score < 1) {
      const sev = a.score === 0 ? "high" : "medium";
      findings.push({
        id: `lh-${device}-${id}`,
        ruleId: id,
        title: a.title || id,
        description: a.description?.replace(/<[^>]*>/g, "").slice(0, 300) || a.title,
        category: id.includes("color-contrast") || id.includes("image-alt") || id.includes("label") ? "accessibility" : id.includes("crawlable") || id.includes("document-title") || id.includes("meta-description") ? "seo" : "performance",
        severity: sev,
        device,
        viewport,
        recommendation: a.displayValue ? `${a.displayValue}. ${a.description?.replace(/<[^>]*>/g, "").slice(0,200)}` : a.description?.replace(/<[^>]*>/g, "").slice(0,300),
        helpUrl: `https://web.dev/${id}/`,
        urlPath,
        evidence: a.displayValue || undefined,
      });
    }
  }
  return findings;
}
