// Cliente de la API. NEXT_PUBLIC_API_URL se fija al compilar.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export type Health = {
  status: string;
  models: number;
  mode: string;
  encoder: string;
  max_upload_mb: number;
};

export type Example = {
  id: string;
  patient: number;
  slices: number;
  filename: string;
  network: string | null;
};

export type Analysis = {
  study: {
    name: string;
    slices: number;
    height: number;
    width: number;
    display: [number, number]; // [alto, ancho] de las imágenes que se muestran
    spacing_mm: [number, number, number] | null;
    source: string;
    series: string | null;
    orientation_known: boolean;
    image_left_is: string | null;
    seconds: number;
  };
  model: { networks: number; note: string | null };
  result: {
    slices_with_region: number;
    range: [number, number] | null;
    best_slice: number;
    area_px: { left: number[]; right: number[] };
    voxels: { left: number; right: number };
    volume_cm3: { left: number; right: number } | null;
    certainty: (number | null)[];
    certainty_mean: number | null;
    review: { index: number; reason: "extremo" | "certeza_baja" }[];
  };
  warnings: string[];
  limits: string[];
  images: string[];
  labels: string[];
  probability: string[];
  mask_nifti_b64: string;
};

export class ApiError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, init);
  } catch {
    throw new ApiError("No hay conexión con el servidor de análisis.");
  }
  if (!res.ok) {
    let detail = "El servidor no pudo procesar la solicitud.";
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
    } catch {
      /* respuesta sin cuerpo JSON */
    }
    throw new ApiError(detail, res.status);
  }
  return res.json();
}

export const getHealth = () => request<Health>("/health", { cache: "no-store" });
export const getExamples = () => request<Example[]>("/examples");
export const thumbnailUrl = (id: string) => `${API_URL}/examples/${id}/thumbnail`;

export function analyzeFiles(files: File[]): Promise<Analysis> {
  const body = new FormData();
  for (const f of files) body.append("files", f, f.name);
  return request<Analysis>("/analyze", { method: "POST", body });
}

export const analyzeExample = (id: string) => request<Analysis>(`/examples/${id}/analyze`, { method: "POST" });
