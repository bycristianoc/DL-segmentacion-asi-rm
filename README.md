# Segmentación de la articulación sacroilíaca en RM

Proyecto del curso MINE-4210 Análisis con Deep Learning (Universidad de los Andes, Grupo 09), en colaboración con
la Fundación Santa Fe de Bogotá. **Herramienta académica; no es un dispositivo médico.**

| Carpeta | Contenido | Despliegue |
|---|---|---|
| `api/` | FastAPI + modelo (ensamble de 3 U-Net 2.5D) | GCP Cloud Run |
| `web/` | Frontend Next.js | Vercel |
| `ml/` | Pipeline de datos, anotación, entrenamiento y resultados | — |
| `docs/` | Artículo, presentación, guía del curso y despliegue | — |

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

## Ramas

`rama de trabajo → PR → dev → PR → main`. Solo `main` despliega. Ver [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md).

## Qué hace

1. Se carga un estudio: carpeta o `.zip` DICOM, NIfTI, `.raw` o una imagen. También hay tres casos de prueba.
2. La API (`POST /analyze`) lee el estudio, lo lleva a la orientación de entrenamiento y segmenta cada corte con el
   ensamble de 3 U-Net 2.5D.
3. El visor muestra las marcas, el mapa de certeza, el tamaño por corte y los cortes a revisar, y permite
   descargar la región en NIfTI.

Los casos de prueba se analizan solo con la red que no los vio al entrenar. Límites y desempeño real:
`docs/REVISION_EXHAUSTIVA.md`.

## Datos

Gut, D. (2022). *Knee and sacroiliac joints MRI scans*. Mendeley Data, https://doi.org/10.17632/425fcppvkn.1
(CC BY 4.0). Los `.raw` no se versionan: `python ml/scripts/01_download_data.py`.
**No se versionan datos de pacientes** (`.dcm`, `test-data/`).
