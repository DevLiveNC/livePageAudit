import type { Page } from "playwright";
import type { Finding, Device } from "../schema.js";

export async function checkSeo(page: Page, device: Device, urlPath: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const viewport = page.viewportSize()!;
  const data = await page.evaluate(() => {
    const title = document.title || "";
    const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") || "";
    const h1s = Array.from(document.querySelectorAll("h1"));
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href") || "";
    const viewportMeta = document.querySelector('meta[name="viewport"]')?.getAttribute("content") || "";
    const robots = document.querySelector('meta[name="robots"]')?.getAttribute("content") || "";
    const lang = document.documentElement.getAttribute("lang") || "";
    const images = Array.from(document.querySelectorAll("img")).map((img) => ({
      src: img.getAttribute("src") || "",
      alt: img.getAttribute("alt"),
      width: img.naturalWidth,
      height: img.height,
    }));
    const hasTitle = title.trim().length > 0;
    const hasH1 = h1s.length > 0;
    return { title, metaDesc, h1Count: h1s.length, canonical, viewportMeta, robots, lang, images, hasTitle, hasH1, url: location.href };
  });

  const add = (f: Omit<Finding, "device" | "viewport" | "urlPath">) => {
    findings.push({ ...f, device, viewport: { width: viewport.width, height: viewport.height }, urlPath });
  };

  if (!data.hasTitle) {
    add({
      id: `seo-${device}-missing-title`,
      ruleId: "seo-missing-title",
      title: "Missing <title>",
      description: "Page has no <title> or it is empty. Search engines use title for ranking and display.",
      category: "seo",
      severity: "high",
      recommendation: "Add a unique, descriptive <title> (50–60 chars) that includes primary keyword and brand.",
      helpUrl: "https://developers.google.com/search/docs/crawling-indexing/title-link",
    });
  } else if (data.title.length < 20) {
    add({
      id: `seo-${device}-short-title`,
      ruleId: "seo-short-title",
      title: "Title too short",
      description: `Title is only ${data.title.length} characters.`,
      category: "seo",
      severity: "low",
      recommendation: "Expand title to 50–60 characters with page-specific description.",
      evidence: `"${data.title}"`,
    });
  }

  if (!data.metaDesc) {
    add({
      id: `seo-${device}-missing-meta-desc`,
      ruleId: "seo-missing-meta-description",
      title: "Missing meta description",
      description: "No meta description found. Search results may show auto-generated snippet.",
      category: "seo",
      severity: "medium",
      recommendation: "Add <meta name=\"description\" content=\"...\"> with 120–160 chars summarizing page content.",
    });
  }

  if (data.h1Count === 0) {
    add({
      id: `seo-${device}-missing-h1`,
      ruleId: "seo-missing-h1",
      title: "Missing H1 heading",
      description: "Page has no <h1>. H1 clarifies topic for users and crawlers.",
      category: "seo",
      severity: "medium",
      recommendation: "Add exactly one descriptive <h1> per page.",
    });
  } else if (data.h1Count > 1) {
    add({
      id: `seo-${device}-multiple-h1`,
      ruleId: "seo-multiple-h1",
      title: "Multiple H1 headings",
      description: `Found ${data.h1Count} <h1> elements. May dilute topical focus.`,
      category: "seo",
      severity: "low",
      recommendation: "Use one <h1> and structure remaining headings as <h2>/<h3>.",
      evidence: `h1 count: ${data.h1Count}`,
    });
  }

  if (!data.viewportMeta) {
    add({
      id: `seo-${device}-missing-viewport`,
      ruleId: "seo-missing-viewport",
      title: "Missing viewport meta tag",
      description: "No <meta name=\"viewport\"> — page not optimized for mobile.",
      category: "seo",
      severity: "high",
      recommendation: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.",
    });
  }

  if (!data.lang) {
    add({
      id: `seo-${device}-missing-lang`,
      ruleId: "seo-missing-lang",
      title: "Missing html lang attribute",
      description: "<html> lacks lang attribute, harming accessibility and i18n SEO.",
      category: "seo",
      severity: "medium",
      recommendation: "Set <html lang=\"en\"> (or appropriate locale).",
    });
  }

  // Check images missing alt (SEO + a11y overlap, but keep for SEO)
  const imagesMissingAlt = data.images.filter((img) => img.alt === null || img.alt === undefined);
  if (imagesMissingAlt.length > 0) {
    // We'll report via a11y anyway, but add SEO finding if many
    if (imagesMissingAlt.length >= 2) {
      add({
        id: `seo-${device}-images-alt`,
        ruleId: "seo-images-missing-alt",
        title: `${imagesMissingAlt.length} images missing alt text`,
        description: "Images without alt are invisible to crawlers and screen readers.",
        category: "seo",
        severity: "medium",
        recommendation: "Add descriptive alt attributes. Use empty alt=\"\" for decorative images.",
        evidence: imagesMissingAlt.slice(0,3).map(i=>i.src).join(", "),
      });
    }
  }

  // Check for unoptimized hero image (large file, missing width/height, no loading lazy)
  const heroCheck = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll("img"));
    const hero = imgs.find((img) => {
      const r = img.getBoundingClientRect();
      return r.width > 300 && r.top < 600;
    }) as HTMLImageElement | undefined;
    if (!hero) return null;
    const src = hero.getAttribute("src") || "";
    const hasLoading = hero.hasAttribute("loading");
    const hasFetchPriority = hero.hasAttribute("fetchpriority");
    const hasSizes = hero.hasAttribute("sizes") || hero.hasAttribute("srcset");
    const widthAttr = hero.getAttribute("width");
    const heightAttr = hero.getAttribute("height");
    const rect = hero.getBoundingClientRect();
    return {
      src: src.slice(0, 200),
      naturalWidth: hero.naturalWidth,
      naturalHeight: hero.naturalHeight,
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      hasLoading,
      hasFetchPriority,
      hasSizes,
      widthAttr,
      heightAttr,
      selector: hero.id ? `#${hero.id}` : "img.hero"
    };
  });

  if (heroCheck) {
    const issues: string[] = [];
    // Don't flag loading if fetchpriority is set (LCP optimization) or if hero is above fold eager
    const needsLoading = !heroCheck.hasLoading && !heroCheck.hasFetchPriority;
    if (needsLoading) issues.push("missing loading=\"lazy\" (or eager for LCP)");
    if (!heroCheck.widthAttr || !heroCheck.heightAttr) issues.push("missing explicit width/height");
    if (!heroCheck.hasSizes && heroCheck.naturalWidth > 1200) issues.push("large intrinsic size without srcset/sizes");
    if (issues.length > 0) {
      add({
        id: `seo-${device}-unoptimized-hero`,
        ruleId: "seo-unoptimized-hero-image",
        title: "Unoptimized hero image",
        description: `Hero image may hurt LCP: ${issues.join(", ")}. Intrinsic ${heroCheck.naturalWidth}×${heroCheck.naturalHeight}px.`,
        category: "performance",
        severity: "medium",
        selector: heroCheck.selector,
        boundingBox: heroCheck.rect,
        recommendation: "Compress, serve WebP/AVIF, add width/height, use fetchpriority=\"high\" for LCP image and lazy-load below-fold images. Consider CDN with responsive sizes.",
        evidence: heroCheck.src,
      });
    }
  }

  return findings;
}
