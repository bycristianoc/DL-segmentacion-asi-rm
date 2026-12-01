"""Análisis de estudios: orientación, DICOM, ejemplos y respuesta del endpoint."""
import base64
import io
import zipfile
from pathlib import Path

import cv2
import nibabel as nib
import numpy as np
import pytest
from fastapi.testclient import TestClient

from app import sij_infer as A
from app.main import app

EXAMPLES = Path(__file__).resolve().parents[1] / "examples"


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def _decode(b64: str) -> np.ndarray:
    return cv2.imdecode(np.frombuffer(base64.b64decode(b64), np.uint8), cv2.IMREAD_UNCHANGED)


# --- orientación del NIfTI ------------------------------------------------------------------------

def _save(arr_zyx, affine, path):
    nib.save(nib.Nifti1Image(np.ascontiguousarray(arr_zyx.transpose(2, 1, 0)), affine), str(path))


def test_nifti_sin_orientacion_se_deja_igual(tmp_path):
    vol = A.load_volume(EXAMPLES / "SIJ_3.nii.gz")
    assert not vol.orientation_known and vol.image_left is None


def test_nifti_flip_vertical_de_dcm2niix_se_corrige(tmp_path):
    """dcm2niix guarda el mismo estudio con las filas invertidas (ejes L,S,P); debe dar lo mismo que L,I,P."""
    base = A.load_volume(EXAMPLES / "SIJ_3.nii.gz").data  # (z, y, x)
    sx = sy = sz = 1.0
    lip = np.array([[-sx, 0, 0, 0], [0, 0, -sz, 0], [0, -sy, 0, 0], [0, 0, 0, 1.0]])
    lsp = np.array([[-sx, 0, 0, 0], [0, 0, -sz, 0], [0, sy, 0, 0], [0, 0, 0, 1.0]])
    lip[:3, 3] = [10, 20, 30]
    lsp[:3, 3] = [10, 20, 30]
    _save(base * 2, lip, tmp_path / "a.nii.gz")                   # (ejes L,I,P) valores distintos de 1,1,1
    _save(base[:, ::-1, :] * 2, lsp, tmp_path / "b.nii.gz")       # mismo estudio volteado
    a = A.load_volume(tmp_path / "a.nii.gz")
    b = A.load_volume(tmp_path / "b.nii.gz")
    assert a.orientation_known and b.orientation_known
    np.testing.assert_array_equal(a.data, b.data)
    assert a.image_left == "derecha del paciente"


# --- DICOM ----------------------------------------------------------------------------------------

def _dicom_series(arr_zyx, desc="Cor STIR", uid_series="1.2.3.4", spacing=(0.39, 0.39), dz=3.3, ti=True):
    import pydicom
    from pydicom.dataset import FileDataset, FileMetaDataset
    from pydicom.uid import ExplicitVRLittleEndian, generate_uid

    blobs = []
    for i, sl in enumerate(arr_zyx):
        meta = FileMetaDataset()
        meta.MediaStorageSOPClassUID = "1.2.840.10008.5.1.4.1.1.4"
        meta.MediaStorageSOPInstanceUID = generate_uid()
        meta.TransferSyntaxUID = ExplicitVRLittleEndian
        ds = FileDataset(None, {}, file_meta=meta, preamble=b"\0" * 128)
        ds.SOPClassUID, ds.SOPInstanceUID = meta.MediaStorageSOPClassUID, meta.MediaStorageSOPInstanceUID
        ds.SeriesInstanceUID, ds.SeriesDescription, ds.Modality = uid_series, desc, "MR"
        if ti:
            ds.InversionTime = 150
        ds.Rows, ds.Columns = sl.shape
        ds.PixelSpacing = list(spacing)
        ds.SliceThickness = dz
        ds.ImageOrientationPatient = [1, 0, 0, 0, 0.69, -0.72]
        ds.ImagePositionPatient = [0, i * dz * 0.72, i * dz * 0.69]
        ds.SamplesPerPixel, ds.PhotometricInterpretation = 1, "MONOCHROME2"
        ds.BitsAllocated = ds.BitsStored = 16
        ds.HighBit, ds.PixelRepresentation = 15, 0
        ds.PixelData = sl.astype(np.uint16).tobytes()
        buf = io.BytesIO()
        pydicom.dcmwrite(buf, ds, enforce_file_format=True)
        blobs.append(buf.getvalue())
    return blobs


def test_dicom_en_zip_igual_que_nifti(client):
    base = A.load_volume(EXAMPLES / "SIJ_3.nii.gz").data
    blobs = _dicom_series(base)
    z = io.BytesIO()
    with zipfile.ZipFile(z, "w") as zf:
        for i, b in enumerate(blobs[::-1]):  # desordenados a propósito: se ordenan por posición
            zf.writestr(f"IM{i:04d}", b)
    r = client.post("/analyze", files=[("files", ("estudio.zip", z.getvalue(), "application/zip"))])
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["study"]["source"] == "dicom" and j["study"]["orientation_known"]
    assert j["study"]["spacing_mm"] == pytest.approx([0.39, 0.39, 3.3], abs=0.05)
    assert j["result"]["slices_with_region"] > 5
    assert j["warnings"] == []  # STIR y coronal: sin avisos
    ref = client.post("/analyze", files=[("files", ("SIJ_3.nii.gz", (EXAMPLES / "SIJ_3.nii.gz").read_bytes()))]).json()
    assert j["result"]["slices_with_region"] == ref["result"]["slices_with_region"]


def test_dicom_varios_archivos_y_serie_no_stir_avisa(client):
    base = A.load_volume(EXAMPLES / "SIJ_6.nii.gz").data
    blobs = _dicom_series(base, desc="Axial T1", ti=False)
    files = [("files", (f"{i}.dcm", b)) for i, b in enumerate(blobs)]
    j = client.post("/analyze", files=files).json()
    assert any("STIR" in w for w in j["warnings"])


def test_zip_sin_dicom_da_mensaje_claro(client):
    z = io.BytesIO()
    with zipfile.ZipFile(z, "w") as zf:
        zf.writestr("nota.txt", "hola")
    r = client.post("/analyze", files=[("files", ("x.zip", z.getvalue()))])
    assert r.status_code == 422 and "DICOM" in r.json()["detail"]


# --- respuesta y ejemplos -------------------------------------------------------------------------

def test_respuesta_del_ejemplo_usa_la_red_que_no_lo_vio(client):
    j = client.post("/examples/SIJ_3/analyze").json()
    assert j["model"]["networks"] == 1 and "no lo vio" in j["model"]["note"]
    n = j["study"]["slices"]
    assert len(j["images"]) == len(j["labels"]) == len(j["probability"]) == n
    lab = _decode(j["labels"][j["result"]["best_slice"]])
    assert set(np.unique(lab)) <= {0, 1, 2} and lab.any()
    nii = nib.Nifti1Image.from_bytes(__import__("gzip").decompress(base64.b64decode(j["mask_nifti_b64"])))
    assert nii.shape[2] == n


def test_ejemplos_listan_la_red_que_no_los_vio(client):
    ex = {e["id"]: e for e in client.get("/examples").json()}
    assert ex["SIJ_3"]["network"] == "fold0.pt" and ex["SIJ_6"]["network"] == "fold1.pt"
    assert ex["SIJ_9"]["network"] == "fold2.pt"
    assert client.get("/examples/SIJ_3/thumbnail").headers["content-type"] == "image/jpeg"
    assert client.post("/examples/NOEXISTE/analyze").status_code == 404


def test_archivo_no_admitido(client):
    r = client.post("/analyze", files=[("files", ("informe.pdf", b"%PDF-1.4"))])
    assert r.status_code == 422 and "no se puede analizar" in r.json()["detail"]
