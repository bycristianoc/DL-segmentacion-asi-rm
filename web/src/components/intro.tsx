"use client";

import { useRef } from "react";
import { thumbnailUrl, type Example, type Health } from "@/lib/api";
import { IconArrow, IconFolder, IconUpload } from "./icons";

type Props = {
  health: Health | null;
  examples: Example[];
  connection: "loading" | "ok" | "error";
  dragging: boolean;
  onFiles: (files: File[]) => void;
  onExample: (id: string) => void;
  onRetry: () => void;
};

export function Intro({ health, examples, connection, dragging, onFiles, onExample, onRetry }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);
  const pick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter((f) => !f.name.startsWith("."));
    e.target.value = "";
    if (files.length) onFiles(files);
  };
  const limit = health ? ` Hasta ${health.max_upload_mb} MB.` : "";

  return (
    <div className={`intro enter${dragging ? " dropzone-active" : ""}`}>
      <div>
        <h1>Delimitación automática de la articulación sacroilíaca</h1>
        <p className="lead">
          Cargue una resonancia coronal oblicua STIR. Un modelo de aprendizaje profundo marca en cada corte la línea articular y el hueso subcondral de ambos lados.
        </p>
        <p className="fact">
          <span className="mono">9</span> estudios de entrenamiento · análisis en unos <span className="mono">3</span> segundos
        </p>

        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => fileInput.current?.click()} disabled={connection !== "ok"}>
            <IconUpload /> Elegir archivo
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => dirInput.current?.click()} disabled={connection !== "ok"}>
            <IconFolder /> Elegir carpeta DICOM
          </button>
        </div>
        <p className="drop-hint">
          O arrastre aquí un archivo, una carpeta o un .zip. Se admiten DICOM, NIfTI (.nii, .nii.gz) e imágenes sueltas.{limit} Los archivos se analizan sin guardarse.
        </p>
        {connection === "error" && (
          <p className="alert alert-err" role="alert" style={{ marginTop: 16, maxWidth: 460 }}>
            No hay conexión con el servidor de análisis. <button type="button" className="link-btn" onClick={onRetry}>Reintentar</button>
          </p>
        )}

        <input ref={fileInput} type="file" hidden multiple accept=".dcm,.dicom,.ima,.zip,.nii,.gz,.raw,.png,.jpg,.jpeg" onChange={pick} />
        <input ref={dirInput} type="file" hidden multiple onChange={pick} {...({ webkitdirectory: "" } as object)} />
      </div>

      <div className="examples">
        <h2>Casos de prueba</h2>
        <p>Del conjunto público de Gut (2022). Cada uno se analiza solo con la red que no lo vio al entrenar.</p>
        <div className="example-list">
          {examples.map((e) => (
            <button key={e.id} type="button" className="example" onClick={() => onExample(e.id)} disabled={connection !== "ok"}>
              <span className="thumb">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumbnailUrl(e.id)} alt="" width={76} height={76} />
              </span>
              <span>
                <b>Paciente {e.patient}</b>
                <span className="sub mono">{e.slices} cortes</span>
              </span>
              <IconArrow />
            </button>
          ))}
          {connection === "loading" && examples.length === 0 && <p className="small">Conectando con el servidor…</p>}
        </div>
      </div>
    </div>
  );
}
