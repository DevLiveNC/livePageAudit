import type { Page } from "playwright";
import type { Finding, Device } from "../schema.js";
import fs from "node:fs";

let axeSource: string | null = null;
function getAxeSource() {
  if (axeSource) return axeSource;
  // try multiple resolve paths
  const candidates = [
    "node_modules/axe-core/axe.min.js",
    "node_modules/axe-core/axe.js",
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      axeSource = fs.readFileSync(p, "utf8");
      return axeSource;
    }
  }
  // fallback via require.resolve
  try {
    const resolved = require.resolve("axe-core");
    const dir = resolved.replace(/\/[^/]+$/, "");
    const alt = dir + "/axe.min.js";
    if (fs.existsSync(alt)) {
      axeSource = fs.readFileSync(alt, "utf8");
      return axeSource;
    }
  } catch {}
  throw new Error("axe-core source not found");
}

type AxeResult = {
  violations: Array<{
    id: string;
    impact?: string;
    description: string;
    help: string;
    helpUrl: string;
    nodes: Array<{ target: string[]; html: string; failureSummary?: string; element?: any }>;
  }>;
};

const impactToSeverity: Record<string, Finding["severity"]> = {
  critical: "critical",
  serious: "high",
  moderate: "medium",
  minor: "low",
};

export async function checkA11y(page: Page, device: Device, urlPath: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const viewport = page.viewportSize()!;
  const src = getAxeSource();

  await page.evaluate((axeSrc) => {
    // inject axe only once
    if ((window as any).axe) return;
    const s = document.createElement("script");
    s.textContent = axeSrc;
    document.head.appendChild(s);
  }, src);

  // wait a tick for axe to be ready
  await page.waitForTimeout(300);

  const axeResult: AxeResult = await page.evaluate(async () => {
    // @ts-ignore
    const axe = (window as any).axe;
    if (!axe) throw new Error("axe not injected");
    const res = await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "best-practice"] },
      resultTypes: ["violations"],
    });
    return res;
  });

  for (const v of axeResult.violations) {
    const severity = impactToSeverity[v.impact || "moderate"] || "medium";
    // Create one finding per violating node to allow bounding boxes, but cap
    if (v.nodes.length === 0) {
      findings.push({
        id: `a11y-${device}-${v.id}`,
        ruleId: v.id,
        title: v.help,
        description: v.description,
        category: "accessibility",
        severity,
        device,
        viewport: { width: viewport.width, height: viewport.height },
        recommendation: v.help + ". " + (v.nodes[0]?.failureSummary || "Fix to meet WCAG 2.1 AA."),
        helpUrl: v.helpUrl,
        urlPath,
      });
    } else {
      const capped = v.nodes.slice(0, 6);
      for (let idx = 0; idx < capped.length; idx++) {
        const node = capped[idx];
        const selector = node.target?.[0] || undefined;
        let bbox: any = undefined;
        if (selector) {
          try {
            bbox = await page.evaluate((sel) => {
              const el = document.querySelector(sel) as HTMLElement | null;
              if (!el) return null;
              const r = el.getBoundingClientRect();
              if (r.width === 0 && r.height === 0) return null;
              return { x: r.x, y: r.y, width: r.width, height: r.height };
            }, selector);
          } catch {}
        }
        findings.push({
          id: `a11y-${device}-${v.id}-${idx}`.slice(0, 100),
          ruleId: v.id,
          title: v.help,
          description: v.description,
          category: "accessibility",
          severity,
          device,
          viewport: { width: viewport.width, height: viewport.height },
          selector,
          elementId: selector,
          boundingBox: bbox || undefined,
          recommendation: `Fix: ${v.help}. ${node.failureSummary || "Ensure element meets accessibility criteria."}`.slice(0, 500),
          helpUrl: v.helpUrl,
          urlPath,
          evidence: node.html?.slice(0, 300),
        });
      }
    }
  }

  return findings;
}
