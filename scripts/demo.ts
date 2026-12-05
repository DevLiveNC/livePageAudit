import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { scanUrl, saveReport } from "../engine/runner.js";

const DEMO_ROOT = path.join(process.cwd(), "demo");
const OUT_DIR = path.join(process.cwd(), "public", "samples");

function createStaticServer(root: string): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      // CORS for image loading via picsum etc not needed
      const url = new URL(req.url || "/", `http://${req.headers.host}`);
      let filePath = path.join(root, url.pathname);
      // Handle directory index
      if (url.pathname.endsWith("/")) filePath = path.join(filePath, "index.html");
      // Demo pages are at /demo/v1/ etc but when serving demo root, path is /v1/
      // So resolve correctly
      if (!fs.existsSync(filePath)) {
        // Try demo/v1/index.html fallback for root
        if (url.pathname === "/" || url.pathname === "/index.html") {
          res.writeHead(302, { Location: "/v1/" });
          res.end();
          return;
        }
        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found: " + url.pathname);
        return;
      }
      const stat = fs.statSync(filePath);
      if (stat.isDirectory()) {
        filePath = path.join(filePath, "index.html");
        if (!fs.existsSync(filePath)) {
          res.writeHead(404); res.end("No index"); return;
        }
      }
      const ext = path.extname(filePath);
      const mime: Record<string, string> = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
      const contentType = mime[ext] || "application/octet-stream";
      const data = fs.readFileSync(filePath);
      res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-cache" });
      res.end(data);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as any;
      resolve({ server, port: addr.port });
    });
    server.on("error", reject);
  });
}

async function main() {
  console.log("[demo] starting static server for demo pages");
  const { server, port } = await createStaticServer(DEMO_ROOT);
  const base = `http://127.0.0.1:${port}`;
  console.log(`[demo] server at ${base}`);

  fs.mkdirSync(OUT_DIR, { recursive: true });

  try {
    console.log("[demo] scanning v1 (with flaws) …");
    const reportV1 = await scanUrl({ url: `${base}/v1/` });
    await saveReport(reportV1, path.join(OUT_DIR, "report-v1.json"));
    console.log(`[demo] v1: ${reportV1.findings.length} findings`);

    console.log("[demo] scanning v2 (fixed) …");
    const reportV2 = await scanUrl({ url: `${base}/v2/` });
    // For demo reproducibility, force same conditions timestamp closeness? keep as is but ensure lighthouse version etc same
    // To guarantee comparison flags not mismatched due to viewport, ensure conditions match (they already do)
    await saveReport(reportV2, path.join(OUT_DIR, "report-v2.json"));
    console.log(`[demo] v2: ${reportV2.findings.length} findings`);

    // Also copy demo pages to public for GitHub Pages static hosting
    const demoPublic = path.join(process.cwd(), "public", "demo");
    fs.mkdirSync(path.join(demoPublic, "v1"), { recursive: true });
    fs.mkdirSync(path.join(demoPublic, "v2"), { recursive: true });
    fs.copyFileSync(path.join(DEMO_ROOT, "v1", "index.html"), path.join(demoPublic, "v1", "index.html"));
    fs.copyFileSync(path.join(DEMO_ROOT, "v2", "index.html"), path.join(demoPublic, "v2", "index.html"));
    console.log("[demo] copied demo pages to public/demo");

    console.log("[demo] done. Reports are dashboard-readable under public/samples/");
    console.log("[demo] Lighthouse scores are laboratory measurements.");
  } finally {
    server.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
