"use client";

import { useEffect } from "react";

export default function Modal({ onClose, children, width = 520, label }: { onClose: () => void; children: React.ReactNode; width?: number; label: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/40" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} className="pop-in max-h-[88vh] max-w-[94vw] overflow-auto rounded-lg border border-[var(--line-strong)] bg-[var(--surface)] shadow-[0_12px_40px_var(--shadow)]"
        style={{ width }} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
