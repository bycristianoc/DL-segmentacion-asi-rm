# Pipeline de datos y entrenamiento

Genera las máscaras de entrenamiento y entrena la U-Net 2.5D que usa la API. Segmenta la región periarticular de la
articulación sacroilíaca (línea articular y hueso subcondral adyacente) en resonancia magnética coronal oblicua con
secuencia de inversión-recuperación con tau corto (STIR).

El pipeline tiene dos etapas:

1. **Anotación asistida.** Cajas dibujadas en 4 cortes clave por articulación, interpoladas al resto, guían a
   SAM y MedSAM para generar máscaras iniciales. Un postprocesado automático y correcciones registradas en un JSON
   producen las máscaras de referencia.
2. **Entrenamiento.** U-Net con codificador ResNet18 preentrenado en ImageNet, en variantes 2D y 2.5D (3 cortes
   adyacentes como canales), con validación cruzada de 3 particiones por paciente.

![Pipeline](results/figures/fig_pipeline.png)

## Estructura

```
data/
  raw/            volúmenes .raw descargados y dataset_metadata.json (los .raw no se versionan)
  prompts/        prompts.json (cajas) y corrections.json (correcciones registradas)
  masks_medsam/   máscaras iniciales de MedSAM
  masks_sam/      máscaras iniciales de SAM
  masks_ref/      máscaras de referencia corregidas
src/sij/          biblioteca del pipeline
scripts/          pasos numerados del pipeline
notebooks/        recorrido completo del proyecto, con resultados guardados
results/          tablas, figuras y registros de entrenamiento
```

Las máscaras tienen valor 0 para el fondo, 1 para la articulación del lado izquierdo de la imagen y 2 para la del
derecho.

### `src/sij/`

| Módulo | Función |
|---|---|
| `io.py` | Lectura de `.raw`, normalización y exportación NIfTI |
| `prompts.py` | Cajas por corte e interpolación entre cortes clave |
| `samseg.py` | Máscaras iniciales con SAM y MedSAM |
| `correct.py` | Postprocesado y aplicación de las correcciones registradas |
| `data.py` | Conjunto de datos 2D y 2.5D para la U-Net |
| `model.py` | U-Net y función de pérdida (BCE más Dice) |
| `train.py` | Entrenamiento, validación por paciente y postprocesado |
| `metrics.py` | Dice, IoU, sensibilidad, precisión y HD95 |
| `viz.py` | Superposiciones para revisión visual |

## Ejecución

Desde `ml/`, con Python 3.12 o superior:

```bash
python -m venv .venv && source .venv/bin/activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
pip install -r requirements.txt
```

| Paso | Script | Salida |
|---|---|---|
| 1 | `01_download_data.py` | Descarga los 9 volúmenes y verifica su SHA-256 en `data/raw/` |
| 2 | `02_prepare_volumes.py` | Normalización, NIfTI, montajes y estadísticas |
| 3 | `03_generate_initial_masks.py` | Máscaras iniciales en `data/masks_sam/` y `data/masks_medsam/` |
| 4 | `04_build_reference_masks.py` | `data/masks_ref/`, esfuerzo de corrección y acuerdo con la referencia |
| 4b | `04b_prompt_comparison.py` | Comparación entre caja y un clic |
| 5 | `05_train_cv.py` | Validación cruzada por paciente en `results/cv/` |
| 6 | `06_train_final.py` | Copia el ensamble de los 3 modelos a `../api/model/` |
| 7 | `07_make_figures.py` | Figuras, tablas resumen, intervalos de confianza y sensibilidad al umbral |
| 7b | `07b_extra_analyses.py` | Calibración de probabilidades y aumento en la inferencia |
| 8 | `08_export_app_examples.py` | Casos de ejemplo en `../api/examples/` |

Comandos de entrenamiento:

```bash
python scripts/05_train_cv.py --mode 2.5d --epochs 30 --patience 8
python scripts/05_train_cv.py --mode 2d --epochs 30 --patience 8
python scripts/05_train_cv.py --mode 2.5d --epochs 30 --patience 8 --no-pretrained --tag 25d_scratch
python scripts/06_train_final.py --mode 2.5d
```

El entrenamiento tarda entre 30 y 45 s por época en CPU, y MedSAM entre 7 y 16 s por corte.

## Resultados principales

Validación cruzada de 3 particiones por paciente; cada paciente se evalúa con el modelo que no lo vio (media ± DE
de 9 pacientes, con postprocesado).

| Modelo | Dice | IoU | Sensibilidad | Precisión |
|---|---|---|---|---|
| U-Net 2D | 0,640 ± 0,070 | 0,474 ± 0,077 | 0,740 ± 0,117 | 0,578 ± 0,102 |
| U-Net 2.5D | 0,644 ± 0,037 | 0,476 ± 0,041 | 0,722 ± 0,103 | 0,596 ± 0,083 |
| U-Net 2.5D sin ImageNet | 0,498 ± 0,115 | 0,339 ± 0,110 | 0,579 ± 0,228 | 0,494 ± 0,117 |

Las tablas completas están en `results/tables/` y las curvas de entrenamiento en `results/cv/`.

## Criterio de anotación

- **Qué se segmenta:** la banda periarticular de cada articulación (línea articular y hueso subcondral del sacro y
  del ilion) en los cortes donde la interfaz sacro-ilíaca es identificable. Izquierda y derecha por separado.
- **Qué se corrige** (operaciones en `data/prompts/corrections.json`): máscaras que rellenan la caja con hueso
  alejado de la línea articular (nueva caja ajustada), invasión de vasos o tejidos blandos (borrado con polígono) y
  cortes posteriores sin interfaz identificable (corte vacío).
- **Limitación:** la revisión se hizo con apoyo de un asistente de IA y sin validación de un radiólogo. La
  referencia es un estándar de plata.

## Datos y licencias

Gut, D. (2022). *Knee and sacroiliac joints MRI scans* (versión 1). Mendeley Data.
https://doi.org/10.17632/425fcppvkn.1, licencia CC BY 4.0. Los ejemplos de `../api/examples/` se redistribuyen bajo
esa licencia.

Modelos fundacionales: SAM ViT-B (`facebook/sam-vit-base`) y MedSAM ViT-B (`flaviagiammarino/medsam-vit-base`,
port del checkpoint oficial `medsam_vit_b`).

Herramienta académica; no es un dispositivo médico.
