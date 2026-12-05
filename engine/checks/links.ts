import type { Page } from "playwright";
import type { Finding, Device } from "../schema.js";
import { MAX_LINKS_TO_CHECK } from "../constants.js";

export async function checkLinks(page: Page, device: Device, urlPath: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const viewport = page.viewportSize()!;
  const baseUrl = new URL(page.url());
  const links: Array<{ href: string; text: string; selector: string; bbox: any }> = await page.evaluate(() => {
    const anchors = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"));
    return anchors.slice(0, 80).map((a, i) => {
      const href = a.getAttribute("href") || "";
      const rect = a.getBoundingClientRect();
      const sel = a.id ? `#${CSS.escape(a.id)}` : `a:nth-of-type(${i+1})`;
      return {
        href,
        text: (a.innerText || a.textContent || "").trim().slice(0, 80),
        selector: sel,
        bbox: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      };
    });
  });

  // Filter to same-origin internal links
  const candidates: typeof links = [];
  for (const l of links) {
    if (!l.href) continue;
    if (l.href.startsWith("#") || l.href.startsWith("mailto:") || l.href.startsWith("tel:") || l.href.startsWith("javascript:")) continue;
    try {
      const u = new URL(l.href, baseUrl.href);
      if (u.origin !== baseUrl.origin) continue;
      // Only path links, not external
      candidates.push({ ...l, href: u.href });
    } catch {}
    if (candidates.length >= MAX_LINKS_TO_CHECK) break;
  }

  if (candidates.length === 0) return findings;

  // Use browser fetch via page.evaluate to avoid CORS issues and respect same test server
  const results: Array<{ href: string; ok: boolean; status: number; selector: string; bbox: any; text: string }> = await page.evaluate(async (hrefs) => {
    const out: any[] = [];
    for (const h of hrefs) {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 4000);
        const res = await fetch(h.href, { method: "HEAD", signal: controller.signal, redirect: "follow" } as any);
        clearTimeout(t);
        out.push({ href: h.href, ok: res.ok, status: res.status, selector: h.selector, bbox: h.bbox, text: h.text });
      } catch (e: any) {
        // Try GET if HEAD fails
        try {
          const controller2 = new AbortController();
          const t2 = setTimeout(() => controller2.abort(), 4000);
          const res2 = await fetch(h.href, { method: "GET", signal: controller2.signal } as any);
          clearTimeout(t2);
          out.push({ href: h.href, ok: res2.ok, status: res2.status, selector: h.selector, bbox: h.bbox, text: h.text });
        } catch (e2: any) {
          out.push({ href: h.href, ok: false, status: 0, selector: h.selector, bbox: h.bbox, text: h.text, error: String(e2?.message || e2) });
        }
      }
    }
    return out;
  }, candidates as any);

  for (const r of results) {
    if (!r.ok) {
      const is404 = r.status === 404;
      findings.push({
        id: `links-${device}-${encodeURIComponent(r.href).slice(0,60)}`,
        ruleId: is404 ? "broken-internal-link-404" : "broken-internal-link",
        title: is404 ? "Broken internal link (404)" : `Broken internal link${r.status ? ` (${r.status})` : ""}`,
        description: `Link "${r.text || r.href}" points to ${new URL(r.href).pathname} which returned ${r.status || "network error"}.`,
        category: "links",
        severity: "high",
        device,
        viewport: { width: viewport.width, height: viewport.height },
        selector: r.selector,
        elementId: r.selector,
        boundingBox: r.bbox && r.bbox.width ? r.bbox : undefined,
        recommendation: "Update or remove the link. Verify file exists and path is correct (case-sensitive on deployment).",
        urlPath,
        evidence: r.href,
      });
    }
  }

  return findings;
}
