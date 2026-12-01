"use client";

import { base64ToBlob, describeSpacing, downloadBlob, nf, nf1, type Study } from "@/lib/study";
import { certaintyGradient, type View } from "@/lib/render";
import { IconDownload, IconPlus } from "./icons";

type Props = {
  study: Study;
  z: number;
  view: View;
  onGo: (z: number) => void;
  brightness: number;
  contrast: number;
  onBrightness: (v: number) => void;
  onContrast: (v: number) => void;
  onNew: () => void;
  getCanvases: () => { base: HTMLCanvasElement; over: HTMLCanvasElement };
};

export function Panel({ study, z, view, onGo, brightness, contrast, onBrightness, onContrast, onNew, getCanvases }: Props) {
  const { meta } = study;
  const s = meta.study;
  const r = meta.result;
  const none = r.slices_with_region === 0;
  const spacing = describeSpacing(s.spacing_mm);
  const patientSide = s.image_left_is; // «derecha del paciente» cuando se conoce
  let d = 0;
  const step = () => ({ "--d": d++ }) as React.CSSProperties;

  const leftName = patientSide ? "Izquierda de la pantalla (derecha del paciente)" : "Izquierda de la pantalla";
  const rightName = patientSide ? "Derecha de la pantalla (izquierda del paciente)" : "Derecha de la pantalla";
  const size = (side: "left" | "right") =>
    r.volume_cm3 ? (
      <>≈ {nf1.format(r.volume_cm3[side])} cm³</>
    ) : (
      <>
        {nf.format(r.voxels[side])}
        <small>vóxeles</small>
      </>
    );

  const savePng = () => {
    const { base, over } = getCanvases();
    const c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    const ctx = c.getContext("2d")!;
    if ("filter" in ctx) ctx.filter = `brightness(${brightness}) contrast(${contrast})`;
    ctx.drawImage(base, 0, 0);
    ctx.filter = "none";
    ctx.drawImage(over, 0, 0);
    c.toBlob((b) => b && downloadBlob(b, `corte-${z + 1}.png`), "image/png");
  };
  const saveMask = () => {
    const stem = s.name.replace(/\.(nii(\.gz)?|raw|zip|dcm|png|jpe?g)$/i, "") || "estudio";
    downloadBlob(base64ToBlob(meta.mask_nifti_b64, "application/gzip"), `${stem}_region.nii.gz`);
  };

  return (
    <aside className="panel" aria-label="Resultado del análisis">
      <section className="enter" style={step()}>
        <p className="study-name">{s.series ? s.series : s.name}</p>
        <p className="study-meta mono">
          {s.slices} {s.slices === 1 ? "corte" : "cortes"} · {s.width}×{s.height}
          {spacing ? ` · ${spacing}` : ""}
        </p>
        <p className="study-meta">
          {patientSide
            ? "Orientación leída del archivo: la izquierda de la pantalla es la derecha del paciente."
            : "El archivo no indica la orientación; izquierda y derecha son las de la pantalla."}
        </p>
        <div style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-quiet btn-small" onClick={onNew}>
            <IconPlus /> Analizar otro estudio
          </button>
        </div>
      </section>

      {(meta.warnings.length > 0 || meta.model.note) && (
        <section className="enter" style={step()}>
          {meta.warnings.map((w) => (
            <p key={w} className="alert alert-warn" role="note">{w}</p>
          ))}
          {meta.model.note && <p className="alert alert-note" role="note">{meta.model.note}</p>}
        </section>
      )}

      <section className="enter" style={step()}>
        <h3>Hallazgos</h3>
        {none ? (
          <p className="alert alert-err" role="alert">
            No se encontró la articulación. Compruebe que sea una resonancia coronal oblicua STIR de la pelvis.
          </p>
        ) : (
          <>
            <p className="finding">
              Se delimitó la región en <b>{r.slices_with_region} de {s.slices} cortes</b>, del {r.range![0] + 1} al {r.range![1] + 1}.
            </p>
            <div className="sides">
              <div className="side">
                <span className="dot" style={{ background: "var(--left)" }} />
                <span className="name">{leftName}</span>
                <span className="val mono">{size("left")}</span>
              </div>
              <div className="side">
                <span className="dot" style={{ background: "var(--right)" }} />
                <span className="name">{rightName}</span>
                <span className="val mono">{size("right")}</span>
              </div>
            </div>
            <p className="small" style={{ marginTop: 10 }}>
              {r.volume_cm3 ? "" : "El archivo no indica el tamaño físico, por eso se cuenta en vóxeles. "}
              La estimación puede desviarse más de un 30 % respecto de una delimitación experta.
            </p>
          </>
        )}
      </section>

      {!none && (
        <section className="enter" style={step()}>
          <h3>Revisar con más cuidado</h3>
          <p className="small">Los extremos de la articulación y los cortes donde el modelo duda más que en el resto del estudio.</p>
          <div className="chips" role="group" aria-label="Cortes para revisar">
            {r.review.map((f) => (
              <button
                key={f.index}
                type="button"
                className="chip mono"
                aria-current={f.index === z}
                title={f.reason === "extremo" ? "Extremo de la región" : "Certeza baja respecto de los demás cortes"}
                onClick={() => onGo(f.index)}
              >
                {f.index + 1}
              </button>
            ))}
            {r.review.length === 0 && <span className="small">Ninguno destaca en este estudio.</span>}
          </div>
          {view === "certainty" && (
            <>
              <div className="legend-ramp" style={{ background: certaintyGradient }} />
              <p className="small mono" style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                <span>menos certeza</span>
                <span>más certeza</span>
              </p>
              <p className="small" style={{ marginTop: 8 }}>
                La certeza compara zonas dentro del estudio. No es un porcentaje de acierto: el modelo suele mostrarse más seguro de lo que acierta.
              </p>
            </>
          )}
        </section>
      )}

      <section className="enter" style={step()}>
        <h3>Imagen</h3>
        <div className="sliders">
          <label>
            Brillo
            <input type="range" min={0.5} max={1.8} step={0.05} value={brightness} onChange={(e) => onBrightness(+e.target.value)} aria-label="Brillo" />
          </label>
          <label>
            Contraste
            <input type="range" min={0.5} max={2} step={0.05} value={contrast} onChange={(e) => onContrast(+e.target.value)} aria-label="Contraste" />
          </label>
        </div>
        {(brightness !== 1 || contrast !== 1) && (
          <p style={{ marginTop: 8 }}>
            <button type="button" className="link-btn small" onClick={() => { onBrightness(1); onContrast(1); }}>Restablecer</button>
          </p>
        )}
      </section>

      <section className="enter stack" style={step()}>
        <h3>Guardar</h3>
        <button type="button" className="btn btn-primary" onClick={saveMask} disabled={none}>
          <IconDownload /> Descargar región (NIfTI)
        </button>
        <button type="button" className="btn btn-quiet" onClick={savePng}>
          <IconDownload /> Descargar este corte (PNG)
        </button>
        <p className="small">La región en NIfTI se abre en 3D Slicer o ITK-SNAP: 0 fondo, 1 izquierda y 2 derecha de la pantalla.</p>
      </section>

      <section className="enter" style={step()}>
        <h3>Antes de usar este resultado</h3>
        <ul className="limits">
          {meta.limits.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>

      <section className="enter keys-row" style={step()}>
        <h3>Atajos</h3>
        <div className="keys">
          <span><kbd>↑</kbd> <kbd>↓</kbd> o la rueda: corte</span>
          <span><kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>: vista</span>
          <span><kbd>C</kbd>: contorno</span>
          <span><kbd>+</kbd> <kbd>−</kbd> <kbd>0</kbd>: zoom</span>
        </div>
      </section>
    </aside>
  );
}
