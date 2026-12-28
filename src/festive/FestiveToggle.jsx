import React from "react";
import { useFestive } from "./useFestive";

// Small fixed switch so anyone can turn festive mode off (or back on).
export default function FestiveToggle() {
  const { enabled, available, setEnabled } = useFestive();
  if (!available) return null;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      onClick={() => setEnabled(!enabled)}
      className="festive-toggle fixed bottom-4 left-4 z-[60] inline-flex items-center gap-2 bg-white/85 backdrop-blur border border-warm rounded-[30px] pl-3 pr-2 py-[6px] text-[12px] text-[#444444] shadow-[0_2px_12px_rgba(0,0,0,0.06)] hover:border-terra transition-colors duration-200"
    >
      <span aria-hidden="true">❄</span>
      <span>Festive</span>
      <span
        aria-hidden="true"
        className={`relative w-7 h-4 rounded-full transition-colors duration-200 ${enabled ? "bg-terra" : "bg-[#D9D2C7]"}`}
      >
        <span
          className={`absolute top-[2px] w-3 h-3 rounded-full bg-white transition-transform duration-200 ${enabled ? "translate-x-[14px]" : "translate-x-[2px]"}`}
        />
      </span>
    </button>
  );
}
