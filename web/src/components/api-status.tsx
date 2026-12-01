"use client";

import { useEffect, useState } from "react";
import { API_URL, getHealth, type Health } from "@/lib/api";

type State = { kind: "loading" } | { kind: "ok"; health: Health } | { kind: "error" };

export function ApiStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const ctrl = new AbortController();
    getHealth(ctrl.signal)
      .then((health) => setState({ kind: "ok", health }))
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ kind: "error" });
      });
    return () => ctrl.abort();
  }, []);

  if (state.kind === "loading") return <p role="status">Conectando con el modelo…</p>;
  if (state.kind === "error")
    return <p role="alert">No se pudo conectar con la API en {API_URL}.</p>;
  return (
    <p role="status">
      Modelo disponible: {state.health.models} redes U-Net {state.health.mode.toUpperCase()} ({state.health.encoder}).
    </p>
  );
}
