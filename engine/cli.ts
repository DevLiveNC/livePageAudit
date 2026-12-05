#!/usr/bin/env node
import { scanUrl, saveReport } from "./runner.js";
import path from "node:path";
import fs from "node:fs";

function printHelp() {
  console.log(`
livepage-audit — scan a URL and produce a versioned JSON report

Usage:
  npm run scan -- <url> [outFile]
  npx tsx engine/cli.ts <url> [outFile]
  node engine/dist/cli.js <url> [outFile]

Args:
  url      http(s) URL to audit (required)
  outFile  path to write report JSON (default: ./reports/<host>-<timestamp>.json)

Options:
  --help, -h   Show help

Examples:
  npm run scan -- https://example.com
  npm run scan -- http://localhost:4173/demo/v1/ ./public/samples/report-v1.json
`);
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h") || args.length === 0) {
    printHelp();
    process.exit(args.length === 0 ? 1 : 0);
  }
  const url = args[0];
  let out = args[1];
  if (!url || !/^https?:\/\//.test(url)) {
    console.error("[audit] error: first argument must be a valid http(s) URL");
    printHelp();
    process.exit(1);
  }
  if (!out) {
    const host = (() => { try { return new URL(url).hostname.replace(/[^a-z0-9]/gi, "-"); } catch { return "report"; }})();
    const ts = new Date().toISOString().replace(/[:.]/g, "-");
    out = path.join("reports", `${host}-${ts}.json`);
  }

  console.log(`[audit] scanning ${url}`);
  console.log(`[audit] output → ${out}`);
  const start = Date.now();
  try {
    const report = await scanUrl({ url });
    await saveReport(report, out);
    const elapsed = ((Date.now() - start) / 1000).toFixed(1);
    console.log(`[audit] done in ${elapsed}s — ${report.findings.length} findings, ${report.scans.length} device scans`);
    console.log(`[audit] Lighthouse scores are laboratory measurements (simulated throttling).`);
    if (report.scans.some(s => s.errors.lighthouse)) {
      console.warn(`[audit] warning: some Lighthouse runs reported errors — see report.scans[].errors.lighthouse`);
    }
  } catch (e: any) {
    console.error("[audit] fatal:", e?.stack || e?.message || e);
    process.exit(1);
  }
}

main();
