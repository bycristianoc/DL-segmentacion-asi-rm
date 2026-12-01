"""API de segmentación de la articulación sacroilíaca.

Desarrollo:  cd api && uvicorn app.main:app --reload
Documentación interactiva: http://localhost:8000/docs
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .config import EXAMPLES_DIR, MODEL_DIR, allowed_origins
from .sij_infer import SIJSegmenter


class Health(BaseModel):
    status: str
    models: int
    mode: str
    encoder: str


class Example(BaseModel):
    id: str
    filename: str


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.segmenter = SIJSegmenter(MODEL_DIR)  # se carga una sola vez al arrancar
    yield


app = FastAPI(title="API de segmentación sacroilíaca", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins(), allow_methods=["GET", "POST"],
                   allow_headers=["*"])


@app.get("/health", response_model=Health)
def health(request: Request) -> Health:
    seg: SIJSegmenter = request.app.state.segmenter
    return Health(status="ok", models=len(seg.models), mode=seg.cfg["mode"], encoder=seg.cfg["encoder"])


@app.get("/examples", response_model=list[Example])
def examples() -> list[Example]:
    files = sorted(p for p in EXAMPLES_DIR.glob("*") if p.is_file())
    return [Example(id=p.name.split(".")[0], filename=p.name) for p in files]
