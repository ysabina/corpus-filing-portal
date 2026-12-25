"use client";

export default function Modal({ onClose, children, width = 520, label }: { onClose: () => void; children: React.ReactNode; width?: number; label: string }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-[#13343b]/25 backdrop-blur-[2px]" onMouseDown={onClose}>
      <div role="dialog" aria-label={label} className="pop-in max-h-[88vh] overflow-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] shadow-[0_20px_60px_rgba(19,52,59,.18)]"
        style={{ width }} onMouseDown={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}
