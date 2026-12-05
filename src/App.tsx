import { useEffect, useMemo, useState } from "react";
import type { Report, Finding, Device } from "../engine/schema";
import { validateReport } from "./lib/validate";
import { compareReports } from "./lib/compare";
import { severityColor, severityLabel, categoryLabel, scoreColor, scoreBg } from "./lib/format";
import { ScoreRow } from "./components/ScoreRing";
import { Screenshot } from "./components/Screenshot";

type View = "report" | "findings" | "compare";

const SAMPLES = [
  { id: "v1", label: "Mesa Mare v1 — before (with flaws)", url: "./samples/report-v1.json" },
  { id: "v2", label: "Mesa Mare v2 — after (fixed)", url: "./samples/report-v2.json" },
];

export default function App() {
  const [reportA, setReportA] = useState<Report | null>(null);
  const [reportB, setReportB] = useState<Report | null>(null);
  const [activeReport, setActiveReport] = useState<Report | null>(null);
  const [view, setView] = useState<View>("report");
  const [device, setDevice] = useState<Device>("mobile");
  const [filterCat, setFilterCat] = useState<string>("all");
  const [filterSev, setFilterSev] = useState<string>("all");
  const [selectedFinding, setSelectedFinding] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const [compareMode, setCompareMode] = useState(false);

  async function loadSample(id: "v1" | "v2") {
    const s = SAMPLES.find((x) => x.id === id)!;
    setLoadingSample(true);
    setError(null);
    try {
      const res = await fetch(s.url);
      if (!res.ok) throw new Error(`Failed to load ${s.url}: ${res.status}`);
      const json = await res.json();
      const v = validateReport(json);
      if (!v.ok) throw new Error(v.errors.join("; "));
      setActiveReport(v.report);
      if (id === "v1") setReportA(v.report);
      if (id === "v2") setReportB(v.report);
      setView("report");
      setSelectedFinding(null);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoadingSample(false);
    }
  }

  async function loadBothForCompare() {
    setLoadingSample(true);
    setError(null);
    try {
      const [r1, r2] = await Promise.all(
        SAMPLES.map(async (s) => {
          const res = await fetch(s.url);
          const json = await res.json();
          const v = validateReport(json);
          if (!v.ok) throw new Error(v.errors.join("; "));
          return v.report;
        })
      );
      setReportA(r1);
      setReportB(r2);
      setActiveReport(r2);
      setView("compare");
      setCompareMode(true);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setLoadingSample(false);
    }
  }

  function handleImport(e: React.ChangeEvent<HTMLInputElement>, target: "active" | "a" | "b") {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result));
        const v = validateReport(json);
        if (!v.ok) {
          setError("Invalid report: " + v.errors.join("; "));
          return;
        }
        if (target === "active") setActiveReport(v.report);
        if (target === "a") setReportA(v.report);
        if (target === "b") setReportB(v.report);
        setError(null);
      } catch (err: any) {
        setError("Invalid JSON: " + String(err?.message || err));
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  const scan = useMemo(() => activeReport?.scans.find((s) => s.device === device), [activeReport, device]);
  const findingsForDevice = useMemo(() => {
    if (!activeReport) return [];
    let list = activeReport.findings.filter((f) => (f.device as string) === device || (f.device as string) === "both");
    if (filterCat !== "all") list = list.filter((f) => f.category === filterCat);
    if (filterSev !== "all") list = list.filter((f) => f.severity === filterSev);
    // sort by severity
    const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
    return list.sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9));
  }, [activeReport, device, filterCat, filterSev]);

  const selected = useMemo(() => findingsForDevice.find((f) => f.id === selectedFinding) || (selectedFinding ? activeReport?.findings.find((f) => f.id === selectedFinding) : null) || null, [findingsForDevice, selectedFinding, activeReport]);

  // Ensure device sync when selecting finding
  useEffect(() => {
    if (selected && (selected.device as string) !== "both" && selected.device !== device) {
      setDevice(selected.device as Device);
    }
  }, [selected]);

  const comparison = useMemo(() => {
    if (!reportA || !reportB) return null;
    return compareReports(reportA, reportB);
  }, [reportA, reportB]);

  return (
    <div className="min-h-screen bg-[#FDFCF8] text-[#1a1a1a] antialiased selection:bg-[#7ED957]/40">
      <style>{`*:focus-visible{outline:2px solid #7ED957;outline-offset:2px} @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}`}</style>

      {/* Header */}
      <header className="sticky top-0 z-30 bg-[#FDFCF8]/90 backdrop-blur border-b border-black/10">
        <div className="max-w-[1200px] mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#1a1a1a] text-white grid place-items-center font-black text-[14px]">LP</div>
            <div>
              <div className="font-extrabold tracking-tight leading-none">livepage-audit</div>
              <div className="text-[11px] text-[#6b7280] tracking-wide uppercase">Mobil ve masaüstü web denetimi</div>
            </div>
          </div>
          <nav className="flex items-center gap-1" aria-label="Ana gezinme">
            <button onClick={() => setView("report")} className={`px-3 py-2 rounded-full text-sm font-semibold border ${view === "report" ? "bg-[#7ED957] border-[#7ED957] text-[#0f1a0a]" : "bg-white border-black/10 hover:border-black/20"}`}>Rapor</button>
            <button onClick={() => setView("findings")} className={`px-3 py-2 rounded-full text-sm font-semibold border ${view === "findings" ? "bg-[#7ED957] border-[#7ED957] text-[#0f1a0a]" : "bg-white border-black/10 hover:border-black/20"}`}>Bulgular</button>
            <button onClick={() => setView("compare")} className={`px-3 py-2 rounded-full text-sm font-semibold border ${view === "compare" ? "bg-[#7ED957] border-[#7ED957] text-[#0f1a0a]" : "bg-white border-black/10 hover:border-black/20"}`}>Karşılaştır</button>
          </nav>
        </div>
      </header>

      {/* Demo banner */}
      <div className="max-w-[1200px] mx-auto px-4 mt-4">
        <div className="rounded-2xl border border-[#7ED957]/30 bg-white p-4 flex flex-col md:flex-row gap-3 items-start md:items-center justify-between">
          <div>
            <div className="text-sm font-bold">Demoyu kurulum yapmadan deneyin</div>
            <div className="text-sm text-[#555]">KKTC’deki kurgusal Mesa Mare restoranı aynı koşullarda iki kez tarandı. İlk sürümdeki dört sorun ikinci sürümde giderildi.</div>
            <div className="mt-1 text-[12px] text-[#6b7280]">Lighthouse puanları, simülasyon altında yapılan <span className="font-semibold">laboratuvar ölçümleridir</span>.</div>
            <div lang="en" className="mt-1 text-xs text-[#555]">Audit web pages and compare before-and-after reports.</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => loadSample("v1")} className="px-4 py-2 rounded-full bg-[#1a1a1a] text-white text-sm font-semibold hover:bg-black">İlk raporu aç</button>
            <button onClick={() => loadSample("v2")} className="px-4 py-2 rounded-full bg-white border border-black/15 text-sm font-semibold hover:border-black/30">İkinci raporu aç</button>
            <button onClick={loadBothForCompare} className="px-4 py-2 rounded-full bg-[#7ED957] text-[#0f1a0a] text-sm font-bold hover:brightness-95">Demo raporlarını karşılaştır</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <a href="./demo/v1/index.html" target="_blank" rel="noreferrer" className="underline decoration-[#7ED957] decoration-2 underline-offset-4">İlk demo sayfası</a>
          <span className="text-[#ccc]">·</span>
          <a href="./demo/v2/index.html" target="_blank" rel="noreferrer" className="underline decoration-[#7ED957] decoration-2 underline-offset-4">İkinci demo sayfası</a>
          <span className="text-[#ccc]">·</span>
          <span className="text-[#6b7280] text-xs self-center">Kendi JSON raporunuzu aşağıdan açabilirsiniz.</span>
        </div>
      </div>

      {/* Import / status */}
      <div className="max-w-[1200px] mx-auto px-4 mt-4 grid md:grid-cols-3 gap-3">
        <label className="flex flex-col gap-1 bg-white border border-black/10 rounded-xl p-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Raporu aç</span>
          <input type="file" accept=".json,application/json" onChange={(e) => handleImport(e, "active")} className="text-sm" />
          <span className="text-xs text-[#6b7280]">Rapor ve Bulgular sekmelerinde açılır.</span>
        </label>
        <label className="flex flex-col gap-1 bg-white border border-black/10 rounded-xl p-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Karşılaştırma · Önce (A)</span>
          <input type="file" accept=".json" onChange={(e) => handleImport(e, "a")} className="text-sm" />
          <span className="text-xs text-[#6b7280] truncate">{reportA ? new URL(reportA.finalUrl).pathname + " — " + new Date(reportA.meta.generatedAt).toLocaleString() : "Dosya seçilmedi"}</span>
        </label>
        <label className="flex flex-col gap-1 bg-white border border-black/10 rounded-xl p-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Karşılaştırma · Sonra (B)</span>
          <input type="file" accept=".json" onChange={(e) => handleImport(e, "b")} className="text-sm" />
          <span className="text-xs text-[#6b7280] truncate">{reportB ? new URL(reportB.finalUrl).pathname + " — " + new Date(reportB.meta.generatedAt).toLocaleString() : "Dosya seçilmedi"}</span>
        </label>
      </div>

      {loadingSample && <div className="max-w-[1200px] mx-auto px-4 mt-4"><div className="bg-white border border-black/10 rounded-xl p-4 text-sm animate-pulse">Loading sample report…</div></div>}

      {error && (
        <div className="max-w-[1200px] mx-auto px-4 mt-4">
          <div role="alert" className="bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] rounded-xl p-4">
            <div className="font-bold">Couldn&apos;t load report</div>
            <div className="text-sm mt-1">{error}</div>
            <div className="text-xs mt-2 text-[#b91c1c]">Expected schemaVersion {activeReport ? "" : "1.0.0"} — ensure file was generated by livepage-audit CLI and not manually edited.</div>
          </div>
        </div>
      )}

      {!activeReport && !error && !loadingSample && (
        <div className="max-w-[1200px] mx-auto px-4 mt-6">
          <div className="bg-white border border-black/10 rounded-2xl p-8 text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#7ED957]/20 text-[#0f1a0a] text-xs font-bold">Rapor yüklenmedi</div>
            <h2 className="mt-3 text-2xl font-extrabold tracking-tight">Bir örnek rapor açın veya kendi raporunuzu seçin</h2>
            <p className="mt-2 text-sm text-[#6b7280] max-w-[60ch] mx-auto">Örnek bulguları incelemek için <b>İlk raporu aç</b> düğmesini kullanın. Kendi sayfanızı denetlemek için <code>npm run scan -- &lt;url&gt;</code> komutunu çalıştırın ve üretilen JSON dosyasını açın.</p>
            <div className="mt-6 grid md:grid-cols-3 gap-3 text-left">
              <div className="border border-black/10 rounded-xl p-4"><div className="font-bold">Denetim kapsamı</div><ul className="text-sm text-[#555] list-disc ml-4 mt-2"><li>Mobilde yatay taşma</li><li>Erişilebilirlik (axe-core)</li><li>Temel SEO eksikleri</li><li>Kırık iç bağlantılar (en fazla 15)</li><li>Performans (Lighthouse laboratuvar puanı)</li></ul></div>
              <div className="border border-black/10 rounded-xl p-4"><div className="font-bold">Rapor karşılaştırması</div><p className="text-sm text-[#555] mt-2">Bulgular URL yolu, kural, cihaz ve sayfa öğesine göre eşleştirilir. Yeni, giderilen ve devam eden sorunlar ile tarama koşullarındaki farklar gösterilir.</p></div>
              <div className="border border-black/10 rounded-xl p-4"><div className="font-bold">Gizlilik</div><p className="text-sm text-[#555] mt-2">Panel hesap gerektirmez. İçe aktarılan raporlar tarayıcınızda işlenir.</p></div>
            </div>
          </div>
        </div>
      )}

      {activeReport && (
        <main className="max-w-[1200px] mx-auto px-4 mt-6 pb-12">
          {/* Report header */}
          <div className="bg-white border border-black/10 rounded-2xl p-4 md:p-5">
            <div className="flex flex-wrap gap-3 items-start justify-between">
              <div>
                <div className="text-xs font-semibold tracking-wide uppercase text-[#6b7280]">Scanned URL</div>
                <div className="font-mono text-sm break-all">{activeReport.finalUrl}</div>
                <div className="text-xs text-[#6b7280] mt-1">Requested: {activeReport.requestedUrl} · {new Date(activeReport.meta.generatedAt).toLocaleString()} · engine v{activeReport.meta.engineVersion} · schema v{activeReport.meta.schemaVersion}</div>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className="px-2 py-1 rounded-full bg-[#f3f3f0] border border-black/10">Mobile {activeReport.meta.conditions.viewports.mobile.width}×{activeReport.meta.conditions.viewports.mobile.height} · {activeReport.meta.conditions.viewports.mobile.name}</span>
                  <span className="px-2 py-1 rounded-full bg-[#f3f3f0] border border-black/10">Desktop {activeReport.meta.conditions.viewports.desktop.width}×{activeReport.meta.conditions.viewports.desktop.height} · {activeReport.meta.conditions.viewports.desktop.name}</span>
                  <span className="px-2 py-1 rounded-full bg-[#fff7ed] border border-[#fed7aa]">Lighthouse {activeReport.meta.conditions.lighthouseVersion} · axe {activeReport.meta.conditions.axeVersion}</span>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setDevice("mobile")} className={`px-4 py-2 rounded-full text-sm font-bold border ${device === "mobile" ? "bg-[#7ED957] border-[#7ED957] text-[#0f1a0a]" : "bg-white border-black/15"}`}>Mobile</button>
                <button onClick={() => setDevice("desktop")} className={`px-4 py-2 rounded-full text-sm font-bold border ${device === "desktop" ? "bg-[#7ED957] border-[#7ED957] text-[#0f1a0a]" : "bg-white border-black/15"}`}>Desktop</button>
              </div>
            </div>

            {view === "report" && (
              <div className="mt-6 grid md:grid-cols-[1.2fr_0.8fr] gap-6">
                <div>
                  <div className="text-sm font-bold mb-3">Scores — {device} <span className="font-normal text-[#6b7280]">(laboratory measurements)</span></div>
                  <ScoreRow scores={scan?.scores || null} />
                  <div className="mt-2 text-[11px] text-[#6b7280]">Lighthouse lab data: simulated Moto G Power throttling, not field data. Use for relative comparison.</div>
                  {scan?.errors.lighthouse && <div className="mt-3 text-xs bg-[#fef3c7] border border-[#fde68a] rounded-lg p-3">Lighthouse missing: {scan.errors.lighthouse}</div>}
                  {scan?.errors.axe && <div className="mt-2 text-xs bg-[#fee2e2] border border-[#fecaca] rounded-lg p-3">Accessibility check error: {scan.errors.axe}</div>}
                  {scan?.errors.links && <div className="mt-2 text-xs bg-[#fee2e2] border border-[#fecaca] rounded-lg p-3">Link check error: {scan.errors.links}</div>}

                  <div className="mt-6">
                    <div className="text-sm font-bold">Priority findings · {device}</div>
                    <div className="mt-2 flex flex-col gap-2">
                      {findingsForDevice.slice(0, 4).map((f) => (
                        <button key={f.id} onClick={() => { setSelectedFinding(f.id); setView("findings"); }} className="text-left bg-[#FDFCF8] border border-black/10 rounded-xl p-3 hover:border-[#7ED957] focus-visible:ring-2 focus-visible:ring-[#7ED957]">
                          <div className="flex gap-2 items-center"><span className={`text-[11px] px-2 py-0.5 rounded-full border font-bold ${severityColor(f.severity)}`}>{severityLabel(f.severity)}</span><span className="text-xs text-[#6b7280]">{categoryLabel(f.category)} · {f.ruleId}</span></div>
                          <div className="font-semibold text-sm mt-1">{f.title}</div>
                          <div className="text-xs text-[#6b7280] line-clamp-2">{f.description}</div>
                        </button>
                      ))}
                      {findingsForDevice.length === 0 && <div className="text-sm text-[#6b7280] border border-dashed border-[#ddd] rounded-xl p-4">No findings for this device — nice! Try switching to {device === "mobile" ? "desktop" : "mobile"} or check other categories.</div>}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="text-sm font-bold mb-3">Screenshot · {device} {scan?.screenshot ? `· ${scan.viewport.width}×${scan.viewport.height}` : ""}</div>
                  <Screenshot
                    dataUrl={scan?.screenshot?.dataUrl}
                    width={scan?.viewport.width || 390}
                    height={scan?.viewport.height || 844}
                    boxes={findingsForDevice.filter((f) => f.boundingBox).map((f) => ({ id: f.id, box: f.boundingBox!, severity: f.severity, label: f.ruleId }))}
                    selectedId={selectedFinding}
                    onSelect={setSelectedFinding}
                  />
                  <div className="text-xs text-[#6b7280] mt-2">Click a marker to inspect. Selecting a finding opens its device view.</div>
                </div>
              </div>
            )}

            {view === "findings" && (
              <div className="mt-6">
                <div className="flex flex-wrap gap-2 items-center">
                  <div className="text-sm font-bold mr-2">Filters</div>
                  <select value={filterCat} onChange={(e) => setFilterCat(e.target.value)} className="border border-black/15 rounded-full px-3 py-1.5 text-sm bg-white">
                    <option value="all">All categories</option>
                    <option value="accessibility">Accessibility</option>
                    <option value="seo">SEO</option>
                    <option value="performance">Performance</option>
                    <option value="visual">Visual</option>
                    <option value="links">Links</option>
                  </select>
                  <select value={filterSev} onChange={(e) => setFilterSev(e.target.value)} className="border border-black/15 rounded-full px-3 py-1.5 text-sm bg-white">
                    <option value="all">All severities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  <span className="text-xs text-[#6b7280] ml-2">{findingsForDevice.length} finding(s)</span>
                </div>

                <div className="mt-4 grid lg:grid-cols-[420px_1fr] gap-4">
                  {/* List */}
                  <div className="flex flex-col gap-2 max-h-[70vh] overflow-auto pr-1">
                    {findingsForDevice.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => setSelectedFinding(f.id)}
                        className={`text-left border rounded-xl p-3 ${selectedFinding === f.id ? "bg-[#7ED957]/15 border-[#7ED957]" : "bg-white border-black/10 hover:border-black/20"}`}
                      >
                        <div className="flex gap-2 items-center flex-wrap">
                          <span className={`text-[11px] px-2 py-0.5 rounded-full border font-bold ${severityColor(f.severity)}`}>{severityLabel(f.severity)}</span>
                          <span className="text-xs text-[#6b7280]">{categoryLabel(f.category)}</span>
                          <span className="text-[11px] font-mono bg-[#f3f3f0] px-1.5 py-0.5 rounded">{f.ruleId}</span>
                        </div>
                        <div className="font-semibold text-sm mt-1">{f.title}</div>
                        <div className="text-xs text-[#555] line-clamp-2">{f.description}</div>
                        {f.selector && <div className="text-[11px] font-mono text-[#6b7280] mt-1 truncate">{f.selector}</div>}
                      </button>
                    ))}
                    {findingsForDevice.length === 0 && <div className="border border-dashed border-[#ddd] rounded-xl p-6 text-sm text-[#6b7280]">No findings match these filters.</div>}
                  </div>

                  {/* Details + screenshot — desktop side-by-side, mobile single column with details expansion */}
                  <div className="flex flex-col gap-4">
                    <Screenshot
                      dataUrl={scan?.screenshot?.dataUrl}
                      width={scan?.viewport.width || 390}
                      height={scan?.viewport.height || 844}
                      boxes={findingsForDevice.filter((f) => f.boundingBox).map((f) => ({ id: f.id, box: f.boundingBox!, severity: f.severity, label: f.ruleId }))}
                      selectedId={selectedFinding}
                      onSelect={setSelectedFinding}
                    />
                    <div className="bg-white border border-black/10 rounded-xl p-4">
                      {!selected ? (
                        <div className="text-sm text-[#6b7280]">Select a finding to see details, selector, and fix.</div>
                      ) : (
                        <div>
                          <div className="flex gap-2 items-center flex-wrap">
                            <span className={`text-xs px-2 py-1 rounded-full border font-bold ${severityColor(selected.severity)}`}>{severityLabel(selected.severity)}</span>
                            <span className="text-xs text-[#6b7280]">{categoryLabel(selected.category)} · {selected.device} · {selected.viewport.width}×{selected.viewport.height}</span>
                          </div>
                          <h3 className="font-extrabold mt-2">{selected.title}</h3>
                          <p className="text-sm text-[#333] mt-1">{selected.description}</p>
                          {selected.selector && (
                            <div className="mt-3">
                              <div className="text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Element</div>
                              <code className="text-xs font-mono bg-[#f3f3f0] px-2 py-1 rounded block mt-1 break-all">{selected.selector}</code>
                            </div>
                          )}
                          <div className="mt-3">
                            <div className="text-xs font-semibold uppercase tracking-wide text-[#6b7280]">How to fix</div>
                            <p className="text-sm bg-[#7ED957]/10 border border-[#7ED957]/30 rounded-lg p-3 mt-1">{selected.recommendation}</p>
                          </div>
                          {selected.helpUrl && <a href={selected.helpUrl} target="_blank" rel="noreferrer" className="inline-block mt-3 text-sm underline decoration-[#7ED957] decoration-2 underline-offset-4">Learn more →</a>}
                          {selected.evidence && <div className="mt-3 text-xs text-[#6b7280]"><div className="font-semibold">Evidence</div><div className="font-mono bg-[#f9f9f7] border border-black/5 rounded p-2 mt-1 break-all">{selected.evidence}</div></div>}
                          {/* Accessible details expansion for mobile */}
                          <details className="mt-4 lg:hidden">
                            <summary className="text-sm font-semibold cursor-pointer">Technical details</summary>
                            <div className="text-xs text-[#555] mt-2 space-y-1">
                              <div>Rule: {selected.ruleId}</div>
                              <div>Category: {selected.category}</div>
                              <div>Device: {selected.device}</div>
                              <div>Path: {selected.urlPath}</div>
                              {selected.boundingBox && <div>Box: x{Math.round(selected.boundingBox.x)} y{Math.round(selected.boundingBox.y)} {Math.round(selected.boundingBox.width)}×{Math.round(selected.boundingBox.height)}</div>}
                            </div>
                          </details>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {view === "compare" && (
              <div className="mt-6">
                {!comparison || !reportA || !reportB ? (
                  <div className="border border-dashed border-[#ddd] rounded-xl p-6 text-sm text-[#6b7280]">
                    İki rapor seçin veya <b>Demo raporlarını karşılaştır</b> düğmesini kullanın.
                    <div className="mt-3 flex gap-2">
                      <button onClick={loadBothForCompare} className="px-4 py-2 rounded-full bg-[#7ED957] text-[#0f1a0a] text-sm font-bold">Load v1 vs v2</button>
                    </div>
                  </div>
                ) : (
                  <div>
                    {comparison.conditionsMismatch && (
                      <div className="bg-[#fffbeb] border border-[#fde68a] rounded-xl p-3 text-sm">
                        <div className="font-bold">Scan conditions differ</div>
                        <div className="text-xs text-[#92400e]">{comparison.conditionDetails.join(" · ") || "Conditions differ — score deltas may not be comparable."}</div>
                      </div>
                    )}

                    <div className="mt-4 grid md:grid-cols-2 gap-4">
                      <div className="bg-white border border-black/10 rounded-xl p-4">
                        <div className="text-xs font-bold uppercase tracking-wide text-[#6b7280]">Before — {new URL(reportA.finalUrl).pathname}</div>
                        <div className="text-xs text-[#6b7280]">{new Date(reportA.meta.generatedAt).toLocaleString()} · {reportA.findings.length} findings</div>
                        <div className="mt-3 flex gap-3">
                          {(["mobile", "desktop"] as Device[]).map((d) => {
                            const s = reportA.scans.find((x) => x.device === d);
                            return <div key={d} className="text-center"><div className="text-xs font-semibold uppercase">{d}</div><div className={`mt-1 w-12 h-12 rounded-full grid place-items-center font-bold text-sm border ${scoreBg(s?.scores?.performance)} ${scoreColor(s?.scores?.performance)}`}>{s?.scores?.performance ?? "—"}</div><div className="text-[11px] text-[#6b7280]">Perf (lab)</div></div>;
                          })}
                        </div>
                        <img src={reportA.scans.find((s) => s.device === device)?.screenshot?.dataUrl || ""} alt="Before screenshot" className="mt-3 w-full rounded-lg border border-black/10" />
                      </div>
                      <div className="bg-white border border-black/10 rounded-xl p-4">
                        <div className="text-xs font-bold uppercase tracking-wide text-[#6b7280]">After — {new URL(reportB.finalUrl).pathname}</div>
                        <div className="text-xs text-[#6b7280]">{new Date(reportB.meta.generatedAt).toLocaleString()} · {reportB.findings.length} findings</div>
                        <div className="mt-3 flex gap-3">
                          {(["mobile", "desktop"] as Device[]).map((d) => {
                            const s = reportB.scans.find((x) => x.device === d);
                            const delta = comparison.scoreDeltas.find((x) => x.device === d);
                            return <div key={d} className="text-center"><div className="text-xs font-semibold uppercase">{d}</div><div className={`mt-1 w-12 h-12 rounded-full grid place-items-center font-bold text-sm border ${scoreBg(s?.scores?.performance)} ${scoreColor(s?.scores?.performance)}`}>{s?.scores?.performance ?? "—"}</div><div className="text-[11px] text-[#6b7280]">Perf (lab){delta?.performance != null ? <span className={delta.performance >= 0 ? "text-[#15803d]" : "text-[#dc2626]"}> {delta.performance > 0 ? "+" : ""}{delta.performance}</span> : null}</div></div>;
                          })}
                        </div>
                        <img src={reportB.scans.find((s) => s.device === device)?.screenshot?.dataUrl || ""} alt="After screenshot" className="mt-3 w-full rounded-lg border border-black/10" />
                      </div>
                    </div>

                    <div className="mt-6 grid md:grid-cols-3 gap-4">
                      <div className="bg-white border border-[#fecaca] rounded-xl p-4">
                        <div className="font-bold text-[#991b1b]">New · {comparison.newFindings.length}</div>
                        <div className="text-xs text-[#6b7280]">Appeared in After but not Before</div>
                        <div className="mt-3 flex flex-col gap-2 max-h-[50vh] overflow-auto">
                          {comparison.newFindings.map((c) => (
                            <div key={c.key} className="border border-black/5 rounded-lg p-2">
                              <div className="text-xs font-semibold">{c.finding.title}</div>
                              <div className="text-[11px] text-[#6b7280]">{c.finding.ruleId} · {c.finding.device} · {severityLabel(c.finding.severity)}</div>
                            </div>
                          ))}
                          {comparison.newFindings.length === 0 && <div className="text-xs text-[#6b7280]">No new findings.</div>}
                        </div>
                      </div>
                      <div className="bg-white border border-[#bbf7d0] rounded-xl p-4">
                        <div className="font-bold text-[#14532d]">Fixed · {comparison.fixedFindings.length}</div>
                        <div className="text-xs text-[#6b7280]">In Before, gone in After</div>
                        <div className="mt-3 flex flex-col gap-2 max-h-[50vh] overflow-auto">
                          {comparison.fixedFindings.map((c) => (
                            <div key={c.key} className="border border-black/5 rounded-lg p-2 bg-[#f0fdf4]">
                              <div className="text-xs font-semibold">{c.finding.title}</div>
                              <div className="text-[11px] text-[#6b7280]">{c.finding.ruleId} · {c.finding.device}</div>
                              <div className="text-xs text-[#15803d] mt-1">→ Fix: {c.finding.recommendation.slice(0, 120)}</div>
                            </div>
                          ))}
                          {comparison.fixedFindings.length === 0 && <div className="text-xs text-[#6b7280]">No fixed findings.</div>}
                        </div>
                      </div>
                      <div className="bg-white border border-black/10 rounded-xl p-4">
                        <div className="font-bold">Ongoing · {comparison.ongoing.length}</div>
                        <div className="text-xs text-[#6b7280]">Present in both</div>
                        <div className="mt-3 flex flex-col gap-2 max-h-[50vh] overflow-auto">
                          {comparison.ongoing.map((o) => (
                            <div key={o.key} className="border border-black/5 rounded-lg p-2">
                              <div className="text-xs font-semibold">{o.after.title}</div>
                              <div className="text-[11px] text-[#6b7280]">{o.after.ruleId} · {o.after.device}</div>
                            </div>
                          ))}
                          {comparison.ongoing.length === 0 && <div className="text-xs text-[#6b7280]">No ongoing findings — all resolved or new set differs completely.</div>}
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 bg-white border border-black/10 rounded-xl p-4 overflow-auto">
                      <div className="font-bold">Score deltas (lab)</div>
                      <table className="w-full text-sm mt-3">
                        <thead><tr className="text-xs text-[#6b7280]"><th className="text-left font-semibold">Device</th><th>Perf</th><th>Access</th><th>Best</th><th>SEO</th></tr></thead>
                        <tbody>
                          {comparison.scoreDeltas.map((d) => (
                            <tr key={d.device} className="border-t border-black/5"><td className="py-2 font-semibold">{d.device}</td><td className="text-center">{d.performance != null ? <span className={d.performance >= 0 ? "text-[#15803d]" : "text-[#dc2626]"}>{d.performance > 0 ? "+" : ""}{d.performance}</span> : "—"}</td><td className="text-center">{d.accessibility != null ? <span className={d.accessibility >= 0 ? "text-[#15803d]" : "text-[#dc2626]"}>{d.accessibility > 0 ? "+" : ""}{d.accessibility}</span> : "—"}</td><td className="text-center">{d.bestPractices != null ? <span className={d.bestPractices >= 0 ? "text-[#15803d]" : "text-[#dc2626]"}>{d.bestPractices > 0 ? "+" : ""}{d.bestPractices}</span> : "—"}</td><td className="text-center">{d.seo != null ? <span className={d.seo >= 0 ? "text-[#15803d]" : "text-[#dc2626]"}>{d.seo > 0 ? "+" : ""}{d.seo}</span> : "—"}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer note */}
          <div className="mt-4 text-xs text-[#6b7280] text-center">Reports are versioned (schema {activeReport.meta.schemaVersion}) and include scan conditions for reproducibility. Screenshots are embedded as data URLs.</div>
        </main>
      )}

      <footer className="border-t border-black/10 mt-8 py-6">
        <div className="max-w-[1200px] mx-auto px-4 text-xs text-[#6b7280] flex flex-wrap gap-3 justify-between">
          <div>© 2026 livepage-audit · MIT · No tracking · Static hosting ready (GitHub Pages subpath tested)</div>
          <div className="flex gap-3"><a href="https://github.com" className="underline">GitHub</a><span>Built for agencies &amp; developers · KKTC demo</span></div>
        </div>
      </footer>
    </div>
  );
}
