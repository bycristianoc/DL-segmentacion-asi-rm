# Segmentación de la articulación sacroilíaca en RM con anotación asistida (MedSAM) y U-Net 2.5D

> **Pipeline de datos y entrenamiento.** Los comandos se ejecutan desde `ml/` (`pip install -r requirements.txt`,
> luego `python scripts/01_download_data.py`, ... `08_export_app_examples.py`). El modelo desplegable queda en
> `../api/model/`. Este texto viene del proyecto original; las limitaciones conocidas están en
> `../docs/REVISION_EXHAUSTIVA.md`. La app Gradio que menciona fue reemplazada por `api/` y `web/`.


Proyecto del curso **MINE-4210 Análisis con Deep Learning** — Universidad de los Andes, 202620, Grupo 09
(Cristian Felipe Ochoa Osorio, David Alejandro Abril Medina, Andrés Felipe Lamprea Lucero y Yefran David
Céspedes Cortés), en colaboración con la Fundación Santa Fe de Bogotá.

El objetivo es segmentar automáticamente la **región periarticular de la articulación sacroilíaca (ASI)**
—línea articular y hueso subcondral adyacente— en RM coronal oblicua STIR, partiendo de un conjunto público
**sin máscaras** (9 volúmenes). El flujo tiene dos etapas:

1. **Anotación asistida**: cajas dibujadas en 4 cortes clave por articulación → máscaras iniciales con
   SAM y MedSAM → postprocesado automático + correcciones registradas en un JSON reproducible.
2. **Aprendizaje**: U-Net con codificador ResNet18 (ImageNet), variantes 2D y 2.5D (3 cortes
   adyacentes), validación cruzada de 3 particiones **por paciente**, y despliegue en una app Gradio.

![Pipeline](results/figures/fig_pipeline.png)

## Resultados

**Anotación asistida** (9 volúmenes; mismas cajas para ambos modelos; la referencia se construyó
corrigiendo MedSAM, lo que lo favorece en la comparación):

| | Dice vs. referencia | HD95 (px) |
|---|---|---|
| SAM ViT-B (inicial) | 0,741 ± 0,090 | 15,1 ± 3,8 |
| MedSAM ViT-B (inicial) | 0,938 ± 0,080 | 6,3 ± 6,0 |

72 cajas → máscaras en 103 cortes; 29 operaciones manuales en 24 de 99 cortes (24 %), en 4 de 9 pacientes.

**Cajas frente a un clic** (mismos 198 pares articulación-corte; Dice medio ± DE entre pacientes; para los
clics, el modo de salida del decodificador más favorable a cada modelo):

| Indicación | SAM | MedSAM |
|---|---|---|
| Caja | 0,753 ± 0,070 | 0,957 ± 0,061 |
| Un clic en el centro de la caja | 0,680 ± 0,082 | 0,159 ± 0,047 |
| Un clic «ideal» (centro de la referencia) | 0,690 ± 0,069 | 0,198 ± 0,034 |

MedSAM solo funciona bien guiado por cajas; por eso el flujo de anotación usa cajas.

**Segmentación automática** (validación cruzada de 3 particiones por paciente; cada paciente evaluado con
el modelo que no lo vio; media ± DE de 9 pacientes, con postprocesado):

| Modelo | Dice | IoU | Sensibilidad | Precisión | HD95 (px) |
|---|---|---|---|---|---|
| U-Net 2D | 0,640 ± 0,070 | 0,474 ± 0,077 | 0,740 ± 0,117 | 0,578 ± 0,102 | 23,6 ± 14,5 |
| U-Net 2.5D | 0,644 ± 0,037 | 0,476 ± 0,041 | 0,722 ± 0,103 | 0,596 ± 0,083 | 30,8 ± 12,1 |
| U-Net 2.5D sin ImageNet (ablación) | 0,498 ± 0,115 | 0,339 ± 0,110 | 0,579 ± 0,228 | 0,494 ± 0,117 | 65,2 ± 53,4 |

- IC 95 % (*bootstrap* sobre pacientes): 2.5D 0,621–0,667; 2D 0,599–0,683.
- 2D frente a 2.5D: sin diferencia significativa (diferencia 0,004, IC −0,037 a 0,033; Wilcoxon p = 0,496);
  la 2.5D es más estable entre pacientes.
- Preentrenamiento ImageNet: +0,145 de Dice (IC 0,074 a 0,210; mejor en 8 de 9 pacientes; Wilcoxon p = 0,012).
- Sensibilidad al umbral (análisis, no selección): Dice 0,617–0,645 para umbrales entre 0,3 y 0,7.
- Los errores se concentran en los cortes de los extremos de la articulación (Dice por corte: tercio
  anterior 0,62, medio 0,73, posterior 0,64).

La app usa el ensamble de los 3 modelos 2.5D de la validación cruzada (~6 s por volumen en CPU).

![Dice por paciente](results/figures/fig_cv_dice.png)

## Criterio de anotación

- **Qué se segmenta**: la banda periarticular de cada ASI (línea articular + hueso subcondral del sacro y
  del ilion) en los cortes donde la interfaz sacro-ilíaca es identificable; izquierda y derecha por separado.
- **Qué se corrige** (operaciones en `data/prompts/corrections.json`): máscaras que rellenan la caja con
  hueso alejado de la línea articular (nueva caja ajustada), invasión de vasos o tejidos blandos (borrado con
  polígono) y cortes posteriores donde la interfaz no es identificable (corte vacío).
- **Limitación**: la revisión la hizo el equipo con apoyo de un asistente de IA, **sin validación de un
  radiólogo**; la referencia es un *estándar de plata*.

## Datos y licencias

Datos: Gut, D. (2022). *Knee and sacroiliac joints MRI scans* (Version 1). Mendeley Data.
https://doi.org/10.17632/425fcppvkn.1 — licencia CC BY 4.0. Los ejemplos de `app/examples/` se
redistribuyen bajo esa licencia. Modelos fundacionales: SAM ViT-B (`facebook/sam-vit-base`) y MedSAM ViT-B
(`flaviagiammarino/medsam-vit-base`, port del checkpoint oficial `medsam_vit_b`; el repo
`wanglab/medsam-vit-base` usa normalización de ImageNet y pesos distintos, por eso no se usó).

**Herramienta académica; no es un dispositivo médico.**
