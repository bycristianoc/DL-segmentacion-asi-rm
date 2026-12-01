// Colores de las dos articulaciones: azul y naranja, distinguibles entre sí y sobre la RM en grises.
export const COLOR_LEFT: [number, number, number] = [79, 195, 217];
export const COLOR_RIGHT: [number, number, number] = [240, 160, 80];

export type View = "marks" | "certainty" | "image";

function isEdge(l: Uint8Array, i: number, x: number, y: number, w: number, h: number): boolean {
  const v = l[i];
  if (v === 0) return false;
  return (
    x === 0 || y === 0 || x === w - 1 || y === h - 1 || l[i - 1] !== v || l[i + 1] !== v || l[i - w] !== v || l[i + w] !== v
  );
}

/** Marcas de la región: relleno translúcido y contorno sólido (o solo contorno). */
export function marksImage(labels: Uint8Array, w: number, h: number, opacity: number, outlineOnly: boolean): ImageData {
  const img = new ImageData(w, h);
  const d = img.data;
  const fillA = Math.round(opacity * 255);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const v = labels[i];
      if (v === 0) continue;
      const c = v === 1 ? COLOR_LEFT : COLOR_RIGHT;
      const edge = isEdge(labels, i, x, y, w, h);
      if (!edge && outlineOnly) continue;
      const p = i * 4;
      d[p] = c[0];
      d[p + 1] = c[1];
      d[p + 2] = c[2];
      d[p + 3] = edge ? 255 : fillA;
    }
  }
  return img;
}

// Escala secuencial de baja a alta certeza: azul profundo → verde azulado → verde → amarillo.
const STOPS: [number, number, number][] = [
  [28, 40, 110],
  [14, 130, 150],
  [150, 200, 70],
  [255, 214, 110],
];
const LUT = (() => {
  const t = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const f = (i / 255) * (STOPS.length - 1);
    const a = Math.min(Math.floor(f), STOPS.length - 2);
    const m = f - a;
    for (let k = 0; k < 3; k++) t[i * 3 + k] = Math.round(STOPS[a][k] * (1 - m) + STOPS[a + 1][k] * m);
  }
  return t;
})();

/** Mapa de certeza: transparente donde el modelo no ve articulación. */
export function certaintyImage(prob: Uint8Array, w: number, h: number, opacity: number): ImageData {
  const img = new ImageData(w, h);
  const d = img.data;
  const maxA = Math.max(0.35, opacity) * 255;
  for (let i = 0; i < prob.length; i++) {
    const p = prob[i];
    if (p < 13) continue;
    const o = i * 4;
    d[o] = LUT[p * 3];
    d[o + 1] = LUT[p * 3 + 1];
    d[o + 2] = LUT[p * 3 + 2];
    d[o + 3] = Math.round(maxA * Math.min(1, (p - 13) / 242));
  }
  return img;
}

export const certaintyGradient = `linear-gradient(90deg, ${STOPS.map((s) => `rgb(${s.join(",")})`).join(", ")})`;
