import type { BoundingBox } from "../../engine/schema";

export function Screenshot({
  dataUrl,
  width,
  height,
  boxes,
  selectedId,
  onSelect,
}: {
  dataUrl: string | null | undefined;
  width: number;
  height: number;
  boxes: Array<{ id: string; box: BoundingBox; severity: string; label: string }>;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}) {
  if (!dataUrl) {
    return <div className="w-full h-[300px] flex items-center justify-center bg-[#f3f3f0] border border-[#e5e7eb] rounded-xl text-sm text-[#6b7280]">No screenshot captured</div>;
  }
  // The screenshot is taken at viewport size; we display it responsive but keep coordinate mapping via percentage
  return (
    <div className="relative bg-[#0f0f0f] rounded-xl overflow-hidden border border-black/10">
      <img src={dataUrl} alt="Page screenshot with findings overlay" className="w-full h-auto block" style={{ maxWidth: width }} />
      {/* overlay boxes */}
      <div className="absolute inset-0">
        {/* We need to map bbox coordinates which are in viewport CSS pixels */}
        {/* The displayed image width is responsive; we use % positioning based on viewport width/height */}
        {boxes.map((b) => {
          if (!b.box) return null;
          const left = (b.box.x / width) * 100;
          const top = (b.box.y / height) * 100;
          const w = (b.box.width / width) * 100;
          const h = (b.box.height / height) * 100;
          const isSelected = selectedId === b.id;
          return (
            <button
              key={b.id}
              onClick={() => onSelect?.(b.id)}
              className={`absolute border-2 rounded-[2px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#7ED957] ${isSelected ? "border-[#7ED957] bg-[#7ED957]/20 z-10" : "border-[#ff3b30] bg-[#ff3b30]/15"}`}
              style={{ left: `${left}%`, top: `${top}%`, width: `${w}%`, height: `${h}%` }}
              aria-label={`Finding ${b.label}`}
              title={b.label}
            >
              <span className={`absolute -top-[18px] left-0 text-[10px] font-bold px-1 py-0.5 rounded ${isSelected ? "bg-[#7ED957] text-[#0f1a0a]" : "bg-[#ff3b30] text-white"}`}>{b.label.slice(0, 12)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
