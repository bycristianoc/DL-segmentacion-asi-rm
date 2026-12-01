import { ApiStatus } from "@/components/api-status";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Segmentación de la articulación sacroilíaca en RM</h1>
      <ApiStatus />
      <p className="text-sm opacity-70">Uso académico. No es un dispositivo médico. El visor está en construcción.</p>
    </main>
  );
}
