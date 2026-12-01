# Segmentación de la articulación sacroilíaca en RM

Proyecto del curso MINE-4210 Análisis con Deep Learning (Universidad de los Andes, Grupo 09), en colaboración con
la Fundación Santa Fe de Bogotá. **Herramienta académica; no es un dispositivo médico.**

## Qué hace

1. Se carga un estudio: archivos o `.zip` DICOM, NIfTI, `.raw` o una imagen. También hay tres casos de prueba.
2. La API (`POST /analyze`) lee el estudio, lo lleva a la orientación de entrenamiento y segmenta cada corte con el
   ensamble de 3 U-Net 2.5D.
3. El visor muestra las marcas, el mapa de certeza, el tamaño por corte y los cortes a revisar, y permite
   descargar la región en NIfTI.

Los casos de prueba se analizan solo con la red que no los vio al entrenar.

## Aplicación

| Parte | Carpeta | Tecnología | Enlace |
|---|---|---|---|
| Front-end | `web/` | Next.js, en Vercel | https://sij-asi-rm.vercel.app |
| Back-end | `api/` | FastAPI, en Google Cloud Run | https://sij-api-725254924342.us-central1.run.app ([documentación](https://sij-api-725254924342.us-central1.run.app/docs)) |

Otras carpetas: `ml/` (pipeline de datos, anotación y entrenamiento) y `docs/` (artículo y presentación).

## Levantar en local

Con Docker:

```bash
docker compose up --build      # web http://localhost:3000 · API http://localhost:8000/docs
```

Sin Docker (dos terminales):

```bash
cd api && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/uvicorn app.main:app --reload
```

```bash
cd web && npm ci && npm run dev
```

Pruebas: `cd api && .venv/bin/python -m pytest -q` · `cd web && npm run lint && npm run typecheck && npm run build`

## Demostración

`demo/estudio_demo_coronal_STIR_anonimizado.zip` es un estudio DICOM real (una serie coronal de 25 cortes) con los
datos del paciente eliminados, listo para subirlo a la aplicación con **Elegir archivo**.

## Datos

Gut, D. (2022). *Knee and sacroiliac joints MRI scans*. Mendeley Data, https://doi.org/10.17632/425fcppvkn.1
(CC BY 4.0). Los `.raw` no se versionan: `python ml/scripts/01_download_data.py`.
**No se versionan datos de pacientes** (`.dcm`, `test-data/`).
