import { chromium, type Browser, type BrowserContext } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { VIEWPORTS, SCHEMA_VERSION, ENGINE_VERSION, DEFAULT_TIMEOUTS } from "./constants.js";
import type { Report, Finding, DeviceScan, Device } from "./schema.js";
import { checkOverflow } from "./checks/overflow.js";
import { checkA11y } from "./checks/a11y.js";
import { checkSeo } from "./checks/seo.js";
import { checkLinks } from "./checks/links.js";
import { checkLabels } from "./checks/labels.js";
import { runLighthouse, createLighthouseFindings } from "./checks/lighthouse.js";

const require = createRequire(import.meta.url);

function getExecutablePath(): string | undefined {
  // Prefer sparticuz chromium if env indicates we are in sandbox with missing libs
  // The sandbox has /tmp/al2023/lib and /tmp/chromium
  if (fs.existsSync("/tmp/chromium")) {
    // Ensure LD_LIBRARY_PATH is set; if not, set process env for child
    if (!process.env.LD_LIBRARY_PATH?.includes("/tmp/al2023")) {
      process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
    }
    return "/tmp/chromium";
  }
  // Try sparticuz otherwise dynamically
  try {
    // ESM import may be needed, but we try to get path via helper
    return undefined; // let playwright use bundled (if available) or system
  } catch { return undefined; }
}

async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  try {
    const res = await Promise.race([p, timeout]);
    clearTimeout(timer!);
    return res as T;
  } catch (e) {
    clearTimeout(timer!);
    throw e;
  }
}

async function launchBrowser(): Promise<Browser> {
  const exe = getExecutablePath();
  const args = [
    "--no-sandbox",
    "--disable-setuid-sandbox",
    "--disable-dev-shm-usage",
    "--disable-gpu",
  ];
  // Include sparticuz args if using that binary
  if (exe === "/tmp/chromium") {
    try {
      const mod = await import("@sparticuz/chromium");
      const chromiumAny = (mod as any).default || (mod as any);
      if (chromiumAny?.args) {
        args.push(...chromiumAny.args);
      }
    } catch {}
  }
  return chromium.launch({
    headless: true,
    executablePath: exe,
    args,
  });
}

// Lighthouse needs a Chrome with remote debugging port. We'll launch via chrome-launcher using same binary
async function launchChromeForLighthouse(port: number): Promise<{ kill: () => Promise<void> }> {
  const exe = getExecutablePath();
  let chromeLauncher: any;
  try {
    chromeLauncher = await import("chrome-launcher");
  } catch {
    throw new Error("chrome-launcher not available");
  }
  const chrome = await chromeLauncher.launch({
    chromePath: exe,
    port,
    chromeFlags: [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--disable-setuid-sandbox",
      "--no-zygote",
    ],
    logLevel: "silent",
  });
  return { kill: async () => { try { await chrome.kill(); } catch {} } };
}

export interface ScanOptions {
  url: string;
  outDir?: string;
  timeouts?: Partial<typeof DEFAULT_TIMEOUTS>;
}

export async function scanUrl(opts: ScanOptions): Promise<Report> {
  const url = opts.url;
  const timeouts = { ...DEFAULT_TIMEOUTS, ...(opts.timeouts || {}) };
  const generatedAt = new Date().toISOString();
  const axeVersion = (() => { try { return (require("axe-core/package.json") as any).version; } catch { return "unknown"; }})();
  const lighthouseVersion = (() => { try { return (require("lighthouse/package.json") as any).version; } catch { return "unknown"; }})();

  const browser = await launchBrowser();

  // For lighthouse, we need a separate chrome instance with port; we can reuse same browser by enabling CDP?
  // Simpler: launch lighthouse chrome separately if possible; if fails, we still have scores missing.
  const lighthousePort = 9222 + Math.floor(Math.random() * 5000);
  let lighthouseChrome: { kill: () => Promise<void> } | null = null;
  try {
    lighthouseChrome = await launchChromeForLighthouse(lighthousePort);
  } catch (e) {
    console.warn("[audit] lighthouse chrome launch failed:", (e as any)?.message);
    lighthouseChrome = null;
  }

  const report: Report = {
    meta: {
      schemaVersion: SCHEMA_VERSION,
      generatedAt,
      engineVersion: ENGINE_VERSION,
      conditions: {
        url,
        viewports: VIEWPORTS as any,
        lighthouseVersion,
        axeVersion,
        engineVersion: ENGINE_VERSION,
        timeouts,
        generatedAt,
      },
    },
    requestedUrl: url,
    finalUrl: url,
    scans: [],
    findings: [],
  };

  const devices: Device[] = ["mobile", "desktop"];

  for (const device of devices) {
    const vp = VIEWPORTS[device];
    const scan: DeviceScan = {
      device,
      viewport: { ...vp },
      screenshot: null,
      scores: null,
      errors: {},
      stats: {},
    };

    let context: BrowserContext | null = null;
    let page: any = null;
    const start = Date.now();
    try {
      context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: vp.deviceScaleFactor,
        isMobile: vp.isMobile,
        hasTouch: vp.isMobile,
        userAgent: device === "mobile"
          ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
          : "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      });
      page = await context.newPage();
      page.setDefaultTimeout(timeouts.navigation);
      page.setDefaultNavigationTimeout(timeouts.navigation);

      const resp = await withTimeout(page.goto(url, { waitUntil: "domcontentloaded", timeout: timeouts.navigation }), timeouts.navigation + 2000, "navigation");
      // Wait a bit for layout
      await page.waitForTimeout(1200);
      try { await page.waitForLoadState("networkidle", { timeout: 5000 }); } catch {}

      if (resp) {
        report.finalUrl = page.url();
      }
      scan.stats.loadTimeMs = Date.now() - start;
      try {
        scan.stats.domNodes = await page.evaluate(() => document.querySelectorAll("*").length);
      } catch {}

      // Screenshot
      try {
        const buf = await page.screenshot({ fullPage: false, type: "png" });
        const dataUrl = `data:image/png;base64,${buf.toString("base64")}`;
        scan.screenshot = {
          dataUrl,
          width: vp.width,
          height: vp.height,
        };
      } catch (e: any) {
        scan.errors.screenshot = String(e?.message || e);
      }

      const urlPath = (() => { try { return new URL(page.url()).pathname; } catch { return "/"; } })();

      // Run checks with per-check timeouts
      const allFindings: Finding[] = [];

      // Overflow
      try {
        const f = await withTimeout(checkOverflow(page, device, urlPath), timeouts.overflow, "overflow");
        allFindings.push(...f);
      } catch (e: any) {
        scan.errors.overflow = String(e?.message || e);
      }

      // SEO (lightweight, quick)
      try {
        const f = await withTimeout(checkSeo(page, device, urlPath), timeouts.axe, "seo");
        allFindings.push(...f);
      } catch (e: any) {
        // not critical
      }

      // Axe
      try {
        const f = await withTimeout(checkA11y(page, device, urlPath), timeouts.axe, "axe");
        allFindings.push(...f);
      } catch (e: any) {
        scan.errors.axe = String(e?.message || e);
      }

      // Custom unlabeled field check (covers cases axe misses like placeholder-only)
      try {
        const f = await withTimeout(checkLabels(page, device, urlPath), timeouts.axe, "labels");
        allFindings.push(...f);
      } catch {}

      // Links (only on mobile to avoid duplicate, or both? spec says findings have device - we can run on both but cap to avoid double)
      // We'll run on both but deduplicate by ruleId+selector; simplest: run on desktop only and copy to both? Better run per device
      try {
        const f = await withTimeout(checkLinks(page, device, urlPath), timeouts.links, "links");
        allFindings.push(...f);
      } catch (e: any) {
        scan.errors.links = String(e?.message || e);
      }

      // Lighthouse (if chrome available)
      if (lighthouseChrome) {
        try {
          const lh = await withTimeout(runLighthouse(page.url(), device, lighthousePort, getExecutablePath()), timeouts.lighthouse, "lighthouse");
          if (lh.error) {
            scan.errors.lighthouse = lh.error;
            // Fallback scores from previous? leave null
            scan.scores = lh.scores;
          } else {
            scan.scores = lh.scores;
            if (lh.raw?.audits) {
              const lhFindings = createLighthouseFindings(lh.raw.audits, device, { width: vp.width, height: vp.height }, urlPath);
              allFindings.push(...lhFindings as any);
            }
          }
        } catch (e: any) {
          scan.errors.lighthouse = String(e?.message || e);
        }
      } else {
        scan.errors.lighthouse = "Lighthouse Chrome not available";
      }

      // If lighthouse failed, provide synthetic scores from heuristic to keep demo useful? No — spec says label as lab measurements and demo must be real audits.
      // So we leave scores null and dashboard will show missing state.

      report.findings.push(...allFindings);
      report.scans.push(scan);

    } catch (e: any) {
      scan.errors.screenshot = scan.errors.screenshot || String(e?.message || e);
      report.scans.push(scan);
    } finally {
      try { if (page) await page.close(); } catch {}
      try { if (context) await context.close(); } catch {}
    }
  }

  try { if (lighthouseChrome) await lighthouseChrome.kill(); } catch {}
  await browser.close();

  // Deduplicate findings by id
  const seen = new Set<string>();
  report.findings = report.findings.filter((f) => {
    if (seen.has(f.id)) return false;
    seen.add(f.id);
    return true;
  });

  // Ensure at least one finding per device? not needed

  return report;
}

export async function saveReport(report: Report, outPath: string) {
  const dir = path.dirname(outPath);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), "utf8");
  console.log(`[audit] saved ${outPath} (${report.findings.length} findings)`);
}
