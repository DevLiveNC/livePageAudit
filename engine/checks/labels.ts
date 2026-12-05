import type { Page } from "playwright";
import type { Finding, Device } from "../schema.js";

export async function checkLabels(page: Page, device: Device, urlPath: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const viewport = page.viewportSize()!;
  const data = await page.evaluate(() => {
    const inputs = Array.from(document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea"));
    const res: any[] = [];
    for (const el of inputs) {
      const type = (el as HTMLInputElement).type || el.tagName.toLowerCase();
      if (type === "hidden" || type === "submit" || type === "button") continue;
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const id = el.id;
      const hasLabel = id ? !!document.querySelector(`label[for="${CSS.escape(id)}"]`) : false;
      const ariaLabel = el.getAttribute("aria-label");
      const ariaLabelledBy = el.getAttribute("aria-labelledby");
      const hasAria = !!(ariaLabel && ariaLabel.trim()) || !!(ariaLabelledBy && document.getElementById(ariaLabelledBy));
      const hasTitle = !!el.getAttribute("title");
      // Check if wrapped in label
      const wrappedInLabel = !!el.closest("label");
      const hasAccessibleName = hasLabel || hasAria || hasTitle || wrappedInLabel;
      // Placeholder alone is NOT sufficient per WCAG
      if (!hasAccessibleName) {
        const rect = el.getBoundingClientRect();
        const selector = el.id ? `#${CSS.escape(el.id)}` : el.getAttribute("placeholder") ? `${el.tagName.toLowerCase()}[placeholder=\"${el.getAttribute("placeholder")!.slice(0,20)}\"]` : `${el.tagName.toLowerCase()}:nth-of-type(${inputs.indexOf(el)+1})`;
        res.push({
          selector,
          tag: el.tagName.toLowerCase(),
          type,
          placeholder: el.getAttribute("placeholder") || "",
          rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        });
      }
    }
    return res;
  });

  for (const r of data) {
    findings.push({
      id: `a11y-${device}-unlabeled-${r.selector.replace(/[^a-z0-9_-]/gi,'-').slice(0,60)}`,
      ruleId: "unlabeled-form-field",
      title: "Form field missing label",
      description: `<${r.tag}> ${r.type ? `type="${r.type}"` : ""} has no associated <label> or aria-label. Placeholder alone is insufficient for assistive tech.`,
      category: "accessibility",
      severity: "high",
      device,
      viewport: { width: viewport.width, height: viewport.height },
      selector: r.selector,
      elementId: r.selector,
      boundingBox: r.rect.width ? r.rect : undefined,
      recommendation: "Add a visible <label for=\"id\"> or aria-label/aria-labelledby. Keep placeholder as hint, not replacement.",
      helpUrl: "https://www.w3.org/WAI/tutorials/forms/labels/",
      urlPath,
      evidence: r.placeholder ? `placeholder="${r.placeholder}"` : `type=${r.type}`,
    });
  }
  return findings;
}
