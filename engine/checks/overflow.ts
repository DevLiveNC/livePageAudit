import type { Page } from "playwright";
import type { Finding, Device } from "../schema.js";

export async function checkOverflow(page: Page, device: Device, urlPath: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const viewport = page.viewportSize();
  if (!viewport) return findings;

  const data = await page.evaluate(() => {
    const vw = window.innerWidth;
    const results: any[] = [];
    const docWidth = document.documentElement.scrollWidth;
    const bodyWidth = document.body ? document.body.scrollWidth : 0;
    const maxWidth = Math.max(docWidth, bodyWidth);

    const all = document.querySelectorAll<HTMLElement>("*");
    for (const el of Array.from(all)) {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || rect.width === 0 || rect.height === 0) continue;
      // Skip fixed header that might be vw-wide but we want overflow elements
      // Element extends beyond viewport horizontally
      if (rect.right > vw + 2 || rect.left < -2) {
        const overflow = Math.max(0, rect.right - vw) + Math.max(0, -rect.left);
        // Lower threshold to catch even 10px overflow; ignore tiny subpixel
        if (overflow > 8) {
          const selector = el.id ? `#${CSS.escape(el.id)}` : el.className ? `${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0,2).map(c=>CSS.escape(c)).join('.')}` : el.tagName.toLowerCase();
          // Skip html/body themselves
          if (el.tagName === "HTML" || el.tagName === "BODY") continue;
          results.push({
            selector,
            tag: el.tagName.toLowerCase(),
            rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
            overflow,
            vw,
            maxWidth,
            text: (el.innerText || "").slice(0, 120),
          });
          if (results.length >= 10) break;
        }
      }
    }
    return { vw, maxWidth, results, docWidth, bodyWidth };
  });

  // Report overflow if ANY element overflows, not just when page scrollWidth exceeds viewport
  // This catches absolute-positioned CTAs that visually overflow but dont expand scrollWidth
  for (const r of data.results) {
    // On desktop, be more lenient — only report if significant
    if (device === "desktop" && r.overflow < 16) continue;
    // Avoid duplicating parent + child both overflowing — keep largest overflow first (already sorted by DOM order, but we can dedupe)
    findings.push({
      id: `overflow-${device}-${r.selector.replace(/[^a-z0-9_-]/gi,'-')}`.slice(0,80),
      ruleId: "mobile-overflow",
      title: "Element overflows viewport horizontally",
      description: `Element <${r.tag}> extends ${Math.round(r.overflow)}px beyond the ${data.vw}px viewport, causing horizontal scroll or clipped content. Page width is ${data.maxWidth}px.`,
      category: "visual",
      severity: device === "mobile" ? "high" : "medium",
      device,
      viewport: { width: viewport.width, height: viewport.height },
      selector: r.selector,
      boundingBox: r.rect,
      recommendation: "Constrain width with max-width:100%, use flex-wrap/grid, and avoid fixed widths larger than the viewport. Test at 390px width.",
      helpUrl: "https://web.dev/articles/responsive-web-design-basics",
      urlPath,
      evidence: r.text ? `Text: "${r.text}"` : undefined,
    });
  }

  // Deduplicate by selector+overflow size, keep only most overflowing per selector type
  // Also filter to top 3 most severe to avoid noise
  if (findings.length > 4) {
    findings.sort((a,b) => (b.boundingBox!.width - a.boundingBox!.width));
    // Keep unique selectors
    const seen = new Set<string>();
    const filtered: typeof findings = [];
    for (const f of findings) {
      if (!seen.has(f.selector!)) {
        seen.add(f.selector!);
        filtered.push(f);
      }
      if (filtered.length >= 4) break;
    }
    return filtered;
  }

  return findings;
}
