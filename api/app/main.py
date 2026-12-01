"""API de segmentación de la articulación sacroilíaca.

Desarrollo:  cd api && uvicorn app.main:app --reload
Documentación interactiva: http://localhost:8000/docs
"""
import re
from contextlib import asynccontextmanager
from functools import lru_cache
from pathlib import Path

import anyio
import cv2
import numpy as np
from fastapi import FastAPI, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

from .config import EXAMPLES_DIR, MAX_UPLOAD_MB, MODEL_DIR, allowed_origin_regex, allowed_origins
from .service import analyze, load_upload
from .sij_infer import SIJSegmenter, load_volume, normalize


class Health(BaseModel):
    status: str
    models: int
    mode: str
    encoder: str
    max_upload_mb: int


class Example(BaseModel):
    id: str
    patient: int
    slices: int
    filename: str
    network: str | None  # red que NO vio este caso durante el entrenamiento


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.segmenter = SIJSegmenter(MODEL_DIR)  # se carga una sola vez al arrancar
    yield


app = FastAPI(title="API de segmentación sacroilíaca", version="0.2.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins(), allow_origin_regex=allowed_origin_regex(),
                   allow_methods=["GET", "POST"], allow_headers=["*"])


@app.exception_handler(ValueError)
async def value_error_handler(_: Request, err: ValueError) -> JSONResponse:
    """Los errores de archivo traen un mensaje ya redactado para el usuario final."""
    return JSONResponse(status_code=422, content={"detail": str(err)})


def _example_files() -> dict[str, Path]:
    out = {}
    for p in sorted(EXAMPLES_DIR.glob("*")):
        m = re.match(r"SIJ_(\d+)", p.name)
        if p.is_file() and m:
            out[f"SIJ_{m[1]}"] = p
    return out


def _held_out(seg: SIJSegmenter, example_id: str) -> int | None:
    """Índice de la red del ensamble que no vio este caso (su partición de prueba)."""
    for weight, cases in seg.cfg.get("test_cases", {}).items():
        if example_id in cases and weight in seg.cfg["weights"]:
            return seg.cfg["weights"].index(weight)
    return None


@app.get("/health", response_model=Health)
def health(request: Request) -> Health:
    seg: SIJSegmenter = request.app.state.segmenter
    return Health(status="ok", models=len(seg.models), mode=seg.cfg["mode"], encoder=seg.cfg["encoder"],
                  max_upload_mb=MAX_UPLOAD_MB)


@app.get("/examples", response_model=list[Example])
def examples(request: Request) -> list[Example]:
    seg: SIJSegmenter = request.app.state.segmenter
    out = []
    for ex_id, path in _example_files().items():
        vol = load_volume(path)
        k = _held_out(seg, ex_id)
        out.append(Example(id=ex_id, patient=int(ex_id.split("_")[1]), slices=vol.data.shape[0], filename=path.name,
                           network=seg.cfg["weights"][k] if k is not None else None))
    return out


@lru_cache(maxsize=8)
def _thumbnail(ex_id: str) -> bytes:
    vol = load_volume(_example_files()[ex_id])
    img = normalize(vol.data)[vol.data.shape[0] // 2]
    small = cv2.resize(img, (320, 320), interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode(".jpg", np.clip(small * 255 + 0.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 82])
    return buf.tobytes()


@app.get("/examples/{example_id}/thumbnail")
def example_thumbnail(example_id: str) -> Response:
    if example_id not in _example_files():
        raise HTTPException(404, "No existe ese caso de ejemplo.")
    return Response(_thumbnail(example_id), media_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})


@app.post("/examples/{example_id}/analyze")
def analyze_example(example_id: str, request: Request) -> dict:
    """Analiza un caso de ejemplo solo con la red que no lo vio al entrenar, para no mostrar un resultado
    mejor que el real."""
    seg: SIJSegmenter = request.app.state.segmenter
    files = _example_files()
    if example_id not in files:
        raise HTTPException(404, "No existe ese caso de ejemplo.")
    k = _held_out(seg, example_id)
    note = ("Este caso viene del mismo conjunto público con el que se entrenó el modelo. Se analiza solo con la red "
            "que no lo vio durante el entrenamiento." if k is not None else
            "Este caso viene del conjunto con el que se entrenó el modelo, así que el resultado es más favorable que "
            "el esperado en estudios nuevos.")
    vol = load_volume(files[example_id])
    return analyze(seg, vol, [], networks=[k] if k is not None else None, model_note=note)


@app.post("/analyze")
async def analyze_upload(request: Request, files: list[UploadFile]) -> dict:
    """Recibe un archivo (NIfTI, .raw, imagen, .zip de DICOM) o varios archivos DICOM del mismo estudio."""
    limit = MAX_UPLOAD_MB * 1024 * 1024
    blobs: list[tuple[str, bytes]] = []
    total = 0
    for f in files:
        data = await f.read()
        total += len(data)
        if total > limit:
            raise ValueError(f"Los archivos superan el máximo de {MAX_UPLOAD_MB} MB.")
        blobs.append((f.filename or "archivo", data))
    def work() -> dict:
        vol, warnings = load_upload(blobs)
        return analyze(request.app.state.segmenter, vol, warnings)

    return await anyio.to_thread.run_sync(work)
