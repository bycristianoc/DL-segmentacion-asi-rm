"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { certaintyImage, marksImage, type View } from "@/lib/render";
import type { Study } from "@/lib/study";
import { IconFit, IconMinus, IconPlus } from "./icons";
import { Panel } from "./panel";
import { Segmented } from "./segmented";
import { Timeline } from "./timeline";

const VIEWS = [
  { value: "marks", label: "Marcas", hint: "Tecla 1" },
  { value: "certainty", label: "Certeza", hint: "Tecla 2" },
  { value: "image", label: "Imagen", hint: "Tecla 3" },
] as const;

const MAX_ZOOM = 5;

export function Viewer({ study, onNew }: { study: Study; onNew: () => void }) {
  const { meta, w, h } = study;
  const n = meta.study.slices;
  const res = meta.result;

  const [z, setZ] = useState(res.slices_with_region > 0 ? res.best_slice : Math.floor(n / 2));
  const [view, setView] = useState<View>("marks");
  const [outline, setOutline] = useState(false);
  const [opacity, setOpacity] = useState(0.4);
  const [brightness, setBrightness] = useState(1);
  const [contrast, setContrast] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const base = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; z: number; px: number; py: number; moved: boolean } | null>(null);
  const wheelAcc = useRef(0);
  const zoomRef = useRef(1);

  const flagged = useMemo(() => new Set(res.review.map((r) => r.index)), [res.review]);
  const go = useCallback((next: number) => setZ(Math.min(n - 1, Math.max(0, next))), [n]);

  const setZoomClamped = useCallback((v: number) => {
    const c = Math.min(MAX_ZOOM, Math.max(1, v));
    setZoom(c);
    if (c === 1) setPan({ x: 0, y: 0 });
  }, []);

  // Dibujo del corte: imagen en gris y, encima, las marcas o el mapa de certeza.
  useEffect(() => {
    const b = base.current!.getContext("2d")!;
    b.drawImage(study.images[z], 0, 0);
    const o = over.current!.getContext("2d")!;
    o.clearRect(0, 0, w, h);
    if (view === "marks") o.putImageData(marksImage(study.labels[z], w, h, opacity, outline), 0, 0);
    else if (view === "certainty") o.putImageData(certaintyImage(study.prob[z], w, h, opacity), 0, 0);
  }, [study, z, view, outline, opacity, w, h]);

  // Atajos de teclado. No se animan: se usan cientos de veces por estudio.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key) {
        case "ArrowUp": case "ArrowLeft": case "PageUp": e.preventDefault(); setZ((v) => Math.max(0, v - 1)); break;
        case "ArrowDown": case "ArrowRight": case "PageDown": e.preventDefault(); setZ((v) => Math.min(n - 1, v + 1)); break;
        case "Home": e.preventDefault(); go(res.range ? res.range[0] : 0); break;
        case "End": e.preventDefault(); go(res.range ? res.range[1] : n - 1); break;
        case "1": setView("marks"); break;
        case "2": setView("certainty"); break;
        case "3": setView("image"); break;
        case "c": case "C": setOutline((v) => !v); break;
        case "+": case "=": setZoom((v) => Math.min(MAX_ZOOM, v + 0.5)); break;
        case "-": setZoomClamped(zoomRef.current - 0.5); break;
        case "0": setZoomClamped(1); break;
        default: return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [n, go, res.range, setZoomClamped]);
  useEffect(() => { zoomRef.current = zoom; }, [zoom]);

  // La rueda cambia de corte; con Ctrl o ⌘ (o el gesto de pellizco) acerca la imagen.
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = stageRef.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        setZoomClamped(zoomRef.current * Math.exp(-e.deltaY * 0.01));
        return;
      }
      wheelAcc.current += e.deltaY;
      if (Math.abs(wheelAcc.current) >= 50) {
        const step = Math.sign(wheelAcc.current);
        wheelAcc.current = 0;
        setZ((v) => Math.min(n - 1, Math.max(0, v + step)));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [n, setZoomClamped]);

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".zoom-controls")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, z, px: pan.x, py: pan.y, moved: false };
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (zoom > 1) setPan({ x: d.px + dx, y: d.py + dy });
    else go(d.z + Math.round(dy / 16)); // arrastrar hacia abajo avanza de corte
  };
  const endDrag = () => {
    drag.current = null;
    setDragging(false);
  };

  const sideKnown = meta.study.orientation_known;

  return (
    <>
      <div className="workarea fade">
        <div className="toolbar" role="toolbar" aria-label="Herramientas del visor">
          <Segmented label="Qué se ve sobre la imagen" value={view} options={[...VIEWS]} onChange={setView} />
          <label className="check" title="Tecla C">
            <input type="checkbox" checked={outline} disabled={view !== "marks"} onChange={(e) => setOutline(e.target.checked)} />
            Solo el contorno
          </label>
          <label className="field">
            Intensidad
            <input type="range" min={0.1} max={0.9} step={0.05} value={opacity} onChange={(e) => setOpacity(+e.target.value)} disabled={view === "image"} aria-label="Intensidad del color" />
          </label>
        </div>

        <div
          ref={stageRef}
          className="stage on-dark"
          data-zoomed={zoom > 1}
          data-dragging={dragging}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="frame" style={{ "--ar": w / h, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` } as React.CSSProperties}>
            <canvas ref={base} width={w} height={h} style={{ filter: `brightness(${brightness}) contrast(${contrast})` }} role="img" aria-label={`Corte ${z + 1} de ${n}`} />
            <canvas ref={over} width={w} height={h} />
          </div>

          <div className="hud hud-tl">
            <span className="big mono">Corte {z + 1} / {n}</span>
            <span className="dim">{study.labels[z].some((v) => v) ? "Región delimitada" : "Sin región en este corte"}</span>
          </div>
          {sideKnown && (
            <>
              <span className="hud hud-side hud-l mono" title="Derecha del paciente">D</span>
              <span className="hud hud-side hud-r mono" title="Izquierda del paciente">I</span>
            </>
          )}
          {zoom > 1 && <div className="hud hud-br mono">{Math.round(zoom * 100)} %</div>}

          <div className="zoom-controls">
            <button type="button" className="btn btn-icon" aria-label="Acercar" title="Acercar (+)" onClick={() => setZoomClamped(zoom + 0.5)}><IconPlus /></button>
            <button type="button" className="btn btn-icon" aria-label="Alejar" title="Alejar (−)" onClick={() => setZoomClamped(zoom - 0.5)}><IconMinus /></button>
            <button type="button" className="btn btn-icon" aria-label="Ajustar a la pantalla" title="Ajustar (0)" onClick={() => setZoomClamped(1)}><IconFit /></button>
          </div>
        </div>

        <Timeline n={n} z={z} left={res.area_px.left} right={res.area_px.right} flagged={flagged} onChange={go} />
      </div>

      <Panel
        study={study}
        z={z}
        onGo={go}
        view={view}
        brightness={brightness}
        contrast={contrast}
        onBrightness={setBrightness}
        onContrast={setContrast}
        onNew={onNew}
        getCanvases={() => ({ base: base.current!, over: over.current! })}
      />
    </>
  );
}
