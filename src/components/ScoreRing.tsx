import { scoreBg, scoreColor } from "../lib/format";

export function ScoreRing({ label, value, note }: { label: string; value: number | null | undefined; note?: string }) {
  const display = value == null ? "—" : String(value);
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`w-[64px] h-[64px] rounded-full flex items-center justify-center text-[20px] font-bold border border-black/10 ${scoreBg(value)} ${scoreColor(value)}`} aria-label={`${label} ${display}`}>
        {display}
      </div>
      <div className="text-[11px] font-semibold tracking-wide uppercase text-[#6b7280]">{label}</div>
      {note && <div className="text-[11px] text-[#9a9a9a]">{note}</div>}
    </div>
  );
}

export function ScoreRow({ scores }: { scores: { performance: number | null; accessibility: number | null; bestPractices: number | null; seo: number | null } | null | undefined }) {
  if (!scores) return <div className="text-sm text-[#9a9a9a] border border-dashed border-[#ddd] rounded-lg p-4">Scores unavailable — Lighthouse run failed or timed out. See missing-check state below.</div>;
  return (
    <div className="flex gap-4 justify-start">
      <ScoreRing label="Perf" value={scores.performance} />
      <ScoreRing label="Access" value={scores.accessibility} />
      <ScoreRing label="Best" value={scores.bestPractices} />
      <ScoreRing label="SEO" value={scores.seo} />
    </div>
  );
}
