"""Configuración de la API leída de variables de entorno."""
import os
from pathlib import Path

API_DIR = Path(__file__).resolve().parent.parent
MODEL_DIR = Path(os.getenv("MODEL_DIR", API_DIR / "model"))
EXAMPLES_DIR = Path(os.getenv("EXAMPLES_DIR", API_DIR / "examples"))
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "30"))  # Cloud Run admite 32 MiB por petición con HTTP/1


def allowed_origin_regex() -> str | None:
    """Patrón opcional para orígenes variables (p. ej. las vistas previas de Vercel de la rama dev)."""
    return os.getenv("ALLOWED_ORIGIN_REGEX") or None


def allowed_origins() -> list[str]:
    """Orígenes del frontend autorizados por CORS (separados por comas)."""
    raw = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000")
    return [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
