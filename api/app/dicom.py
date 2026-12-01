"""Lectura de estudios DICOM (varios archivos o un .zip) como un volumen coronal.

Solo se usa lo necesario para analizar la imagen: píxeles, orientación, espaciado y el nombre de la serie.
No se leen ni se devuelven datos del paciente, y nada se escribe en disco.
"""
from __future__ import annotations

import io
import re
import zipfile
from collections import defaultdict

import numpy as np

from .sij_infer import Volume, validate_volume

MAX_FILES = 600
MAX_UNZIPPED = 400 * 1024 * 1024  # defensa contra zips que se expanden sin control


def _read(blob: bytes):
    import pydicom

    try:
        ds = pydicom.dcmread(io.BytesIO(blob), force=False)
    except Exception:  # noqa: BLE001 - no es DICOM
        return None
    return ds if "PixelData" in ds and getattr(ds, "Rows", None) else None


def expand_zip(blob: bytes) -> list[bytes]:
    """Contenido de los archivos de un .zip (se ignoran carpetas y los restos de macOS)."""
    try:
        zf = zipfile.ZipFile(io.BytesIO(blob))
    except zipfile.BadZipFile as err:
        raise ValueError("El archivo .zip está dañado o no es un .zip válido.") from err
    infos = [i for i in zf.infolist() if not i.is_dir() and "__MACOSX" not in i.filename
             and not i.filename.rsplit("/", 1)[-1].startswith(".")]
    if len(infos) > MAX_FILES:
        raise ValueError(f"El .zip tiene demasiados archivos ({len(infos)}); se admiten hasta {MAX_FILES}.")
    if sum(i.file_size for i in infos) > MAX_UNZIPPED:
        raise ValueError("El contenido del .zip es demasiado grande.")
    return [zf.read(i) for i in infos]


def _score(desc: str, has_ti: bool, n: int) -> tuple:
    d = desc.upper()
    stir = ("STIR" in d) or has_ti
    cor = bool(re.search(r"\bCOR", d)) or "CORONAL" in d
    return (2 * stir + 2 * cor, n)


def volume_from_dicom(blobs: list[bytes], name: str = "Estudio DICOM") -> tuple[Volume, list[str]]:
    """Devuelve (volumen, avisos). Si el estudio trae varias series elige la que más se parece a la de
    entrenamiento (coronal con inversión-recuperación) y lo avisa."""
    if len(blobs) > MAX_FILES:
        raise ValueError(f"Hay demasiados archivos ({len(blobs)}); se admiten hasta {MAX_FILES}.")
    series: dict[str, list] = defaultdict(list)
    for b in blobs:
        ds = _read(b)
        if ds is not None:
            series[str(getattr(ds, "SeriesInstanceUID", "serie"))].append(ds)
    if not series:
        raise ValueError("No se encontraron imágenes DICOM en los archivos seleccionados.")

    def info(group):
        d = group[0]
        return str(getattr(d, "SeriesDescription", "") or ""), hasattr(d, "InversionTime")

    best_uid = max(series, key=lambda u: _score(*info(series[u]), len(series[u])))
    group = series[best_uid]
    desc, has_ti = info(group)
    warnings: list[str] = []
    if len(series) > 1:
        warnings.append(f"El estudio trae {len(series)} series; se analizó «{desc or 'sin nombre'}», la más parecida "
                        "a la de entrenamiento (coronal, inversión-recuperación con tau corto, STIR).")
    if not (("STIR" in desc.upper()) or has_ti):
        warnings.append(f"La serie «{desc or 'sin nombre'}» no parece una secuencia de inversión-recuperación con "
                        "tau corto (STIR); la red se entrenó solo con ese tipo de secuencia y el resultado puede no ser confiable.")

    first = group[0]
    iop = [float(v) for v in getattr(first, "ImageOrientationPatient", [1, 0, 0, 0, 1, 0])]
    row, col = np.array(iop[:3]), np.array(iop[3:])
    normal = np.cross(row, col)

    frames: list[tuple[float, np.ndarray]] = []
    shape = (int(first.Rows), int(first.Columns))
    for ds in group:
        try:
            px = ds.pixel_array.astype(np.float32)
        except Exception as err:  # noqa: BLE001 - compresión no soportada o imagen dañada
            raise ValueError("No se pudo leer la imagen del estudio DICOM: puede estar comprimida con un formato "
                             "no soportado o dañada.") from err
        if px.ndim != 2 or px.shape != shape:
            continue
        slope = float(getattr(ds, "RescaleSlope", 1) or 1)
        icpt = float(getattr(ds, "RescaleIntercept", 0) or 0)
        pos = getattr(ds, "ImagePositionPatient", None)
        z = float(np.dot([float(v) for v in pos], normal)) if pos is not None else float(getattr(ds, "InstanceNumber", 0))
        frames.append((z, px * slope + icpt))
    if len(frames) < 1:
        raise ValueError("No se pudieron leer los cortes de la serie.")
    frames.sort(key=lambda t: t[0])
    data = np.stack([f for _, f in frames])  # (cortes, filas, columnas), de anterior a posterior

    # Orientación estándar: la izquierda de la imagen es la derecha del paciente y arriba es craneal.
    if col[2] > 0:
        data = data[:, ::-1, :]
    if row[0] < 0:
        data = data[:, :, ::-1]

    zs = np.array([z for z, _ in frames])
    dz = float(np.median(np.abs(np.diff(zs)))) if len(zs) > 1 else float(getattr(first, "SliceThickness", 1) or 1)
    ps = getattr(first, "PixelSpacing", None)
    spacing = (float(ps[1]), float(ps[0]), dz) if ps is not None and dz > 0 else None

    vol = Volume(data, spacing, name, orientation_known=True, image_left="derecha del paciente",
                 source="dicom", series_description=desc or None)
    return validate_volume(vol), warnings
