export function severityLabel(s: string) {
  const map: Record<string, string> = {
    critical: "Critical",
    high: "High",
    medium: "Medium",
    low: "Low",
    info: "Info",
  };
  return map[s] || s;
}

export function severityColor(s: string) {
  // Use label + color, not color alone. Ensure contrast.
  const map: Record<string, string> = {
    critical: "bg-[#1a1a1a] text-white border-[#1a1a1a]",
    high: "bg-[#ef4444] text-white border-[#ef4444]",
    medium: "bg-[#f59e0b] text-[#1a1a1a] border-[#f59e0b]",
    low: "bg-[#e5e7eb] text-[#1a1a1a] border-[#cbd5e1]",
    info: "bg-[#dbeafe] text-[#1e3a8a] border-[#bfdbfe]",
  };
  return map[s] || "bg-gray-100 text-gray-800";
}

export function categoryLabel(c: string) {
  return c.charAt(0).toUpperCase() + c.slice(1);
}

export function scoreColor(score: number | null | undefined) {
  if (score == null) return "text-[#9a9a9a]";
  if (score >= 90) return "text-[#15803d]";
  if (score >= 50) return "text-[#b45309]";
  return "text-[#dc2626]";
}

export function scoreBg(score: number | null | undefined) {
  if (score == null) return "bg-[#f3f3f0]";
  if (score >= 90) return "bg-[#dcfce7]";
  if (score >= 50) return "bg-[#fef3c7]";
  return "bg-[#fee2e2]";
}
