"use client";

import { useRef } from "react";

type Props = {
  n: number;
  z: number;
  left: number[];
  right: number[];
  flagged: Set<number>;
  onChange: (z: number) => void;
};

// Barras de tamaño por corte. Sirve además de deslizador: clic o arrastre para cambiar de corte.
export function Timeline({ n, z, left, right, flagged, onChange }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const max = Math.max(1, ...left, ...right);

  const fromEvent = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const idx = Math.floor(((e.clientX - r.left) / r.width) * n);
    onChange(Math.min(n - 1, Math.max(0, idx)));
  };

  return (
    <div className="timeline">
      <div className="timeline-head">
        <span>Tamaño de la región en cada corte, de anterior a posterior</span>
        <span className="mono">{flagged.size > 0 ? "● revisar con más cuidado" : ""}</span>
      </div>
      <div
        ref={ref}
        className="tl"
        role="slider"
        tabIndex={0}
        aria-label="Corte"
        aria-valuemin={1}
        aria-valuemax={n}
        aria-valuenow={z + 1}
        aria-valuetext={`Corte ${z + 1} de ${n}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromEvent(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons) fromEvent(e);
        }}
      >
        {Array.from({ length: n }, (_, i) => (
          <div key={i} className={`tl-col${i === z ? " sel" : ""}`} style={{ left: `${(i / n) * 100}%`, width: `${100 / n}%` }}>
            {left[i] > 0 && <div className="tl-bar l" style={{ height: `${Math.max(3, (left[i] / max) * 100)}%` }} />}
            {right[i] > 0 && <div className="tl-bar r" style={{ height: `${Math.max(3, (right[i] / max) * 100)}%` }} />}
            {flagged.has(i) && <span className="tl-flag" />}
            <span className="tl-num mono">{n <= 26 || i % 5 === 4 || i === z ? i + 1 : ""}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
