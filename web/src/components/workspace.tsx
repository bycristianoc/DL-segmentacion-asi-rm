"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, analyzeExample, analyzeFiles, getExamples, getHealth, type Example, type Health } from "@/lib/api";
import { filesFromDrop } from "@/lib/files";
import { decodeStudy, type Study } from "@/lib/study";
import { IconBack } from "./icons";
import { Intro } from "./intro";
import { Viewer } from "./viewer";

type Phase =
  | { kind: "idle" }
  | { kind: "loading"; label: string }
  | { kind: "ready"; study: Study; key: number }
  | { kind: "error"; message: string };

export function Workspace() {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [health, setHealth] = useState<Health | null>(null);
  const [examples, setExamples] = useState<Example[]>([]);
  const [connection, setConnection] = useState<"loading" | "ok" | "error">("loading");
  const [dragging, setDragging] = useState(false);
  const run = useRef(0); // descarta respuestas de análisis que ya no son los últimos

  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.all([getHealth(), getExamples()])
      .then(([h, ex]) => {
        if (!alive) return;
        setHealth(h);
        setExamples(ex);
        setConnection("ok");
      })
      .catch(() => alive && setConnection("error"));
    return () => {
      alive = false;
    };
  }, [attempt]);
  const retry = useCallback(() => {
    setConnection("loading");
    setAttempt((a) => a + 1);
  }, []);

  const analyze = useCallback(async (label: string, job: () => Promise<Awaited<ReturnType<typeof analyzeFiles>>>) => {
    const id = ++run.current;
    setPhase({ kind: "loading", label });
    try {
      const meta = await job();
      const study = await decodeStudy(meta);
      if (id === run.current) setPhase({ kind: "ready", study, key: id });
    } catch (err) {
      if (id !== run.current) return;
      setPhase({ kind: "error", message: err instanceof ApiError ? err.message : "No se pudo analizar el archivo." });
    }
  }, []);

  const onFiles = useCallback(
    (files: File[]) => analyze(files.length === 1 ? files[0].name : `${files.length} archivos`, () => analyzeFiles(files)),
    [analyze],
  );
  const onExample = useCallback(
    (id: string) => {
      const ex = examples.find((e) => e.id === id);
      void analyze(ex ? `Paciente ${ex.patient}` : id, () => analyzeExample(id));
    },
    [analyze, examples],
  );

  // Soltar archivos en cualquier parte de la pantalla.
  const depth = useRef(0);
  useEffect(() => {
    const has = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    const enter = (e: DragEvent) => { if (has(e)) { depth.current++; setDragging(true); } };
    const leave = (e: DragEvent) => { if (has(e) && --depth.current <= 0) { depth.current = 0; setDragging(false); } };
    const over = (e: DragEvent) => { if (has(e)) e.preventDefault(); };
    const drop = async (e: DragEvent) => {
      if (!has(e)) return;
      e.preventDefault();
      depth.current = 0;
      setDragging(false);
      const files = await filesFromDrop(e.dataTransfer!);
      if (files.length && connection === "ok") onFiles(files);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [connection, onFiles]);

  const reset = () => {
    run.current++;
    setPhase({ kind: "idle" });
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand-row">
          {phase.kind !== "idle" && (
            <button type="button" className="btn btn-quiet btn-small" onClick={reset}>
              <IconBack /> Inicio
            </button>
          )}
          <button type="button" className="brand" onClick={reset} aria-label="Ir al inicio">
            Articulación sacroilíaca
          </button>
        </div>
        <p className="notice">Uso académico</p>
      </header>

      <div className="main">
        {phase.kind === "idle" && (
          <Intro health={health} examples={examples} connection={connection} dragging={dragging} onFiles={onFiles} onExample={onExample} onRetry={retry} />
        )}

        {phase.kind === "loading" && (
          <div className="stage-msg fade" role="status" aria-live="polite">
            <div style={{ display: "grid", gap: 14 }}>
              <h2>Analizando {phase.label}</h2>
              <p>Leyendo el estudio y delimitando la región en cada corte.</p>
              <div className="bar" />
            </div>
          </div>
        )}

        {phase.kind === "error" && (
          <div className="stage-msg fade" role="alert">
            <div style={{ display: "grid", gap: 14, justifyItems: "center" }}>
              <h2>No se pudo analizar el archivo</h2>
              <p>{phase.message}</p>
              <button type="button" className="btn btn-primary" onClick={reset}>Elegir otro estudio</button>
            </div>
          </div>
        )}

        {phase.kind === "ready" && <Viewer key={phase.key} study={phase.study} onNew={reset} />}
      </div>

      {dragging && connection === "ok" && (
        <div className="drop-veil" aria-hidden="true">
          <div>Suelte para analizar el estudio</div>
        </div>
      )}
    </div>
  );
}
