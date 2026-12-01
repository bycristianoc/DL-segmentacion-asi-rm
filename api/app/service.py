"""Análisis de un estudio y armado de la respuesta para el visor."""
from __future__ import annotations

import base64
import tempfile
import threading
from pathlib import Path

import cv2
import nibabel as nib
import numpy as np

from .dicom import expand_zip, volume_from_dicom
from .sij_infer import SIJSegmenter, Volume, load_volume

DISPLAY_MAX = 512
_LOCK = threading.Semaphore(1)  # una inferencia a la vez: cada una usa ~2 GB de memoria

DICOM_EXT = (".dcm", ".dicom", ".ima")
LIMITS = [
    "Se entrenó con 9 estudios coronales oblicuos de inversión-recuperación con tau corto (STIR) de un solo origen; en otros equipos o secuencias el "
    "resultado puede ser distinto.",
    "Delimita la anatomía; no indica sacroileítis ni ningún otro hallazgo.",
    "Las máscaras de entrenamiento no fueron validadas por un radiólogo.",
    "El tamaño de la región puede desviarse más de un 30 % respecto de una delimitación experta.",
]


def _png(a: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", a, [cv2.IMWRITE_PNG_COMPRESSION, 6])
    if not ok:
        raise RuntimeError("No se pudo codificar la imagen.")
    return base64.b64encode(buf.tobytes()).decode()


def load_upload(files: list[tuple[str, bytes]]) -> tuple[Volume, list[str]]:
    """Convierte los archivos subidos en un volumen. Devuelve (volumen, avisos)."""
    if not files:
        raise ValueError("No se recibió ningún archivo.")
    names = [n for n, _ in files]
    if len(files) == 1:
        name, blob = files[0]
        low = name.lower()
        if low.endswith(".zip"):
            return volume_from_dicom(expand_zip(blob), name=name)
        if low.endswith(DICOM_EXT) or ("." not in Path(name).name and not low.endswith(".gz")):
            return volume_from_dicom([blob], name=name)
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / Path(name).name  # el nombre importa para los .raw de Gut
            path.write_bytes(blob)
            return load_volume(path), []
    # varios archivos: deben ser los cortes de un mismo estudio DICOM
    if any(n.lower().endswith((".nii", ".nii.gz", ".raw", ".png", ".jpg", ".jpeg")) for n in names):
        raise ValueError("Seleccione un solo archivo de imagen, o todos los archivos DICOM de un estudio.")
    stem = Path(names[0]).parent.name or "Estudio DICOM"
    return volume_from_dicom([b for _, b in files], name=stem)


def _resize_stack(a: np.ndarray, size: tuple[int, int], interp: int) -> np.ndarray:
    return np.stack([cv2.resize(s, size, interpolation=interp) for s in a])


def mask_nifti_b64(labels: np.ndarray, vol: Volume) -> str:
    sx, sy, sz = vol.spacing or (1.0, 1.0, 1.0)
    if vol.orientation_known:  # ejes (L, I, P): se abre bien orientado en 3D Slicer o ITK-SNAP
        aff = np.array([[-sx, 0, 0, 0], [0, 0, -sz, 0], [0, -sy, 0, 0], [0, 0, 0, 1.0]])
    else:
        aff = np.diag([sx, sy, sz, 1.0])
    img = nib.Nifti1Image(np.ascontiguousarray(labels.transpose(2, 1, 0)).astype(np.uint8), aff)
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "m.nii.gz"
        nib.save(img, str(p))
        return base64.b64encode(p.read_bytes()).decode()


def analyze(seg: SIJSegmenter, vol: Volume, warnings: list[str], networks: list[int] | None = None,
            model_note: str | None = None) -> dict:
    with _LOCK:
        res = seg.segment(vol, networks=networks)
    labels, prob, vol01, st = res["labels"], res["prob"], res["vol01"], res["stats"]
    n, h, w = labels.shape

    scale = min(1.0, DISPLAY_MAX / max(h, w))
    size = (max(1, round(w * scale)), max(1, round(h * scale)))
    if scale < 1.0:
        img_d = _resize_stack(vol01, size, cv2.INTER_AREA)
        lab_d = _resize_stack(labels, size, cv2.INTER_NEAREST)
        prob_d = _resize_stack(prob, size, cv2.INTER_AREA)
    else:
        img_d, lab_d, prob_d = vol01, labels, prob
    img8 = np.clip(img_d * 255 + 0.5, 0, 255).astype(np.uint8)
    prob8 = np.clip(prob_d * 255 + 0.5, 0, 255).astype(np.uint8)

    area_l, area_r = st["area_izq"], st["area_der"]
    with_region = [z for z in range(n) if area_l[z] + area_r[z] > 0]
    cert = st["confianza_corte"]
    review: list[dict] = []
    if len(with_region) >= 3:
        vals = np.array([cert[z] for z in with_region], dtype=float)
        low = float(np.percentile(vals, 25))
        for z in with_region:
            if z in (with_region[0], with_region[-1]):
                review.append({"index": z, "reason": "extremo"})
            elif cert[z] is not None and cert[z] <= low:
                review.append({"index": z, "reason": "certeza_baja"})
    out_warnings = list(warnings) + list(st.get("avisos", []))

    result = {
        "slices_with_region": len(with_region),
        "range": [with_region[0], with_region[-1]] if with_region else None,
        "best_slice": int(np.argmax(np.asarray(area_l) + np.asarray(area_r))) if with_region else n // 2,
        "area_px": {"left": area_l, "right": area_r},
        "voxels": {"left": st["voxeles_izq"], "right": st["voxeles_der"]},
        "volume_cm3": ({"left": st["volumen_mm3"]["izq"] / 1000, "right": st["volumen_mm3"]["der"] / 1000}
                       if "volumen_mm3" in st else None),
        "certainty": cert,
        "certainty_mean": st["confianza_media"] if with_region else None,
        "review": review,
    }
    return {
        "study": {
            "name": vol.name, "slices": n, "height": h, "width": w, "display": [size[1], size[0]],
            "spacing_mm": list(vol.spacing) if vol.spacing else None, "source": vol.source,
            "series": vol.series_description, "orientation_known": vol.orientation_known,
            "image_left_is": vol.image_left, "seconds": round(st["segundos"], 2),
        },
        "model": {"networks": len(networks) if networks else len(seg.models), "note": model_note},
        "result": result,
        "warnings": out_warnings,
        "limits": LIMITS,
        "images": [_png(s) for s in img8],
        "labels": [_png(s) for s in lab_d.astype(np.uint8)],
        "probability": [_png(s) for s in prob8],
        "mask_nifti_b64": mask_nifti_b64(labels, vol),
    }
