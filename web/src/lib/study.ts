import type { Analysis } from "./api";

// Un estudio ya decodificado, listo para dibujar.
export type Study = {
  meta: Analysis;
  w: number;
  h: number;
  images: ImageBitmap[];
  labels: Uint8Array[]; // 0 fondo, 1 izquierda de la pantalla, 2 derecha
  prob: Uint8Array[]; // 0-255
};

async function bitmap(b64: string): Promise<ImageBitmap> {
  const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
  return createImageBitmap(blob);
}

function channel(bmp: ImageBitmap): Uint8Array {
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  const rgba = ctx.getImageData(0, 0, bmp.width, bmp.height).data;
  const out = new Uint8Array(bmp.width * bmp.height);
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4];
  return out;
}

export async function decodeStudy(meta: Analysis): Promise<Study> {
  const [h, w] = meta.study.display;
  const images = await Promise.all(meta.images.map(bitmap));
  const labels = (await Promise.all(meta.labels.map(bitmap))).map(channel);
  const prob = (await Promise.all(meta.probability.map(bitmap))).map(channel);
  return { meta, w, h, images, labels, prob };
}

export const nf = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
export const nf1 = new Intl.NumberFormat("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function describeSpacing(s: [number, number, number] | null): string | null {
  if (!s) return null;
  const f = (v: number) => new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(v);
  return `${f(s[0])} × ${f(s[1])} × ${f(s[2])} mm`;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}
