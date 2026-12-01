// Cliente de la API. NEXT_PUBLIC_API_URL se fija al compilar.
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export type Health = { status: string; models: number; mode: string; encoder: string };

export async function getHealth(signal?: AbortSignal): Promise<Health> {
  const res = await fetch(`${API_URL}/health`, { signal, cache: "no-store" });
  if (!res.ok) throw new Error(`La API respondió ${res.status}`);
  return res.json();
}
