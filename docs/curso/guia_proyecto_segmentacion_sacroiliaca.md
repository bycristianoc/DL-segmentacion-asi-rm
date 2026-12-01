# Guía de trabajo — Proyecto ADL 2026-20

**Segmentación de la articulación sacroilíaca (ASI) en RM mediante anotación asistida (SAM/MedSAM) y U-Net**

> Documento de apoyo construido a partir de: el enunciado del proyecto, las presentaciones S1–S14 (sin S8), el repositorio `nicolastibata/MINE_4210_ADL_202620` (laboratorios 1–11 y talleres 1–4) y la ficha pública del dataset en Mendeley Data.
>
> **Límites de esta revisión (léelos antes de confiar en algo):**
> - **Versión 2 (12-nov-2026):** ya inspeccioné los 9 archivos `.raw` de la carpeta `sacroiliac joint` que descargaste (dimensiones, intensidades y revisión visual de los cortes). Lo marcado con **[VERIFICADO]** sale de esa inspección; lo marcado con **[VERIFICAR]** sigue pendiente porque los archivos no traen cabecera ni metadatos.
> - La revisión visual es mía y no es una lectura radiológica: sirve para decidir el pipeline, no para afirmar hallazgos clínicos.
> - Los talleres del repositorio solo contienen enunciado y rúbrica, no código.
> - Las recomendaciones que van más allá del material del curso están marcadas con **[EXTRA]**: son práctica habitual en segmentación médica, no contenido de las diapositivas.

---

## 0. Resumen ejecutivo

- **Qué se evalúa en realidad:** no es "el Dice más alto". El enunciado pide evaluar **un flujo** (anotación asistida → U-Net) en un escenario de **9 volúmenes**. Un Dice modesto con validación honesta y limitaciones bien discutidas vale más que un Dice alto con fuga de datos.
- **Las 3 decisiones que más pesan en el resultado:**
  1. **Qué es exactamente "la articulación" en la máscara** (criterio de anotación). Define el techo de Dice alcanzable.
  2. **Validación por paciente sin fuga** (leave-one-patient-out) y sin usar el fold de prueba para early stopping ni para escoger hiperparámetros.
  3. **Cómo calculas Dice** (por paciente, solo clase articulación, sin inflarlo con el fondo ni con cortes vacíos).
- **Modelo candidato más probable a ganar:** U-Net **2.5D** (3 cortes adyacentes como canales) con **encoder preentrenado**, pérdida **Dice + BCE**, aumentación moderada y posprocesamiento por componentes conexas. Pero debe ganarle a la línea base 2D en la comparación pareada por paciente; si no, quédate con la simple.
- **Entregables medibles (uno por objetivo específico):**

| Objetivo del enunciado | Entregable concreto |
|---|---|
| Generar máscaras iniciales con SAM/MedSAM | Máscaras por corte + tabla comparando modelo y tipo de prompt |
| Cuantificar correcciones | Tabla de "esfuerzo de corrección" (Dice inicial vs. corregida, % de cortes editados, tiempo) |
| Entrenar U-Net / U-Net 2.5D | Tabla de ablación de configuraciones bajo el mismo esquema de validación |
| Evaluar desempeño y estabilidad | Dice por paciente, media ± DE entre particiones y entre semillas, peor caso, análisis de errores |

---

## 1. Lectura del enunciado: qué sí y qué no

**Sí está dentro del alcance**
- Segmentar la **estructura anatómica** (ASI), no detectar sacroileítis.
- Usar SAM **o** MedSAM para máscaras iniciales; corregirlas con un **criterio documentado**.
- Registrar el **nivel de corrección** como indicador de utilidad de la anotación asistida.
- Partición **a nivel de paciente/volumen**.
- **Dice** como métrica principal + complementarias "cuando resulte pertinente".
- Reportar **promedio y variabilidad entre particiones**.
- Interpretar con cautela: sobreajuste y representatividad limitada.
- Distinguir conclusiones **sólidas** de resultados **preliminares/exploratorios**.

**No está dentro del alcance (no gastes tiempo aquí)**
- Clasificar sacroileítis activa / edema óseo.
- Validación clínica exhaustiva de todas las máscaras.
- Adaptar el modelo a los datos de la FSFB (el enunciado dice aplicarlo "sin adaptación adicional").

**Fase opcional FSFB**
- Con máscaras de referencia → métricas cuantitativas.
- Sin máscaras → **solo** análisis exploratorio cualitativo, sin métricas de segmentación.

---

## 2. Los datos

### 2.1 Ficha pública

- **Nombre:** *Knee and sacroiliac joints MRI scans*, Mendeley Data, v1, 21-sep-2022, DOI `10.17632/425fcppvkn.1`, autor Daniel Gut. Licencia **CC BY 4.0** (debes citarlo).
- **Propósito original:** estudiar si los superpíxeles mejoran la confiabilidad de anotaciones médicas. Artículo asociado: Gut et al., *Use of superpixels for improvement of inter-rater and intra-rater reliability during annotation of medical images*, Medical Image Analysis 94:103141 (2024).
- **Formato declarado:** `.raw`, big-endian, 16 bits; nombre `type_patientNo_width_height_slicesNo_bytesPerPixel_.raw`.

### 2.2 Lo que hay en tu descarga **[VERIFICADO]**

**Estructura de la carpeta**

```text
Knee and sacroiliac joints MRI scans/
├── sacroiliac joint/          # 9 archivos SIJ_<n>_400_400_<cortes>_2_.raw  ← lo que usa el proyecto
└── knee joint/
    ├── Precontrast/           # 6 archivos KNEE_<n>_448_448_<cortes>_2_.raw
    └── Postcontrast/          # los mismos 6 pacientes, 27–39 cortes
```

- **No hay máscaras ni anotaciones** en ninguna carpeta: todo el *ground truth* lo produces tú.
- **No hay cabeceras ni metadatos**: sin espaciado de vóxel, sin grosor de corte, sin secuencia, sin lateralidad.
- La rodilla **no** hace parte del alcance (ver nota al final de esta sección).

**Los 9 volúmenes sacroilíacos** (estadísticas sobre todos los vóxeles, incluida la banda de ceros)

| Archivo | Cortes | Mediana | p99.5 | Máx | % vóxeles en 0 |
|---|---|---|---|---|---|
| SIJ_1 | 18 | 104 | 282 | 557 | 17.9 |
| SIJ_2 | 24 | 250 | 866 | 1636 | 11.9 |
| SIJ_3 | 18 | 326 | 941 | 1592 | 0.8 |
| SIJ_4 | 20 | 277 | 998 | 1638 | 4.4 |
| SIJ_5 | 23 | 266 | 853 | 1523 | 1.7 |
| SIJ_6 | 20 | 296 | 918 | 1531 | 2.2 |
| SIJ_7 | 18 | 504 | 1412 | 2891 | 15.5 |
| SIJ_8 | 18 | 494 | 1423 | 2360 | 12.7 |
| SIJ_9 | 22 | 429 | 1487 | 2541 | 13.5 |
| **Total** | **181** | | | | |

**Hechos confirmados y qué implican**

| Hecho | Implicación para el proyecto |
|---|---|
| 400 × 400 px en plano, todos iguales | No hace falta reescalar. 400 es divisible por 16: una U-Net de 4 niveles de *pooling* funciona en resolución nativa. Para 5 niveles, rellena a 416 o recorta a 384 |
| **181 cortes en total** (18–24 por volumen) | El conjunto completo son 181 imágenes 2D. Anotar todo es viable; entrenar desde cero es frágil → aumentación y transfer learning pesan mucho |
| Tamaño de archivo = 400 × 400 × cortes × 2 bytes exactos | El último número del nombre son **bytes** por píxel (2), no bits |
| Big-endian confirmado (leído como little-endian la imagen es ruido) | `dtype='>u2'` |
| Orden de ejes `(cortes, alto, ancho)` produce imágenes correctas | `reshape(n, 400, 400)` |
| Numeración SIJ_1…SIJ_9 con `patientNo` distinto | 9 pacientes → 9 grupos para la validación |
| Escala de intensidad muy distinta entre volúmenes (p99.5 de 282 a 1487; SIJ_1 es ~5 veces más "oscuro" que SIJ_9) | **Normalización por volumen obligatoria**. SIJ_1 es candidato a ser el peor caso en LOPO |
| Banda negra de ceros en la parte inferior (hasta ~18 % del volumen) | Calcula percentiles y z-score **solo con vóxeles > 0**; si no, el p0.5 siempre es 0 y la normalización queda sesgada |
| Rango útil < 3000 en 16 bits | Al pasar a 8 bits para SAM, reescala con percentiles por volumen, no dividiendo por 65535 (la imagen quedaría negra) |
| Pocos cortes y gruesos: la anatomía cambia mucho entre cortes vecinos | 3D completo no es viable. El beneficio de 2.5D **no está garantizado**: hay que medirlo |

**Observaciones visuales (mías, no radiológicas)**

- Plano compatible con **coronal oblicuo** (semicoronal) de la pelvis posterior; los cortes van de anterior a posterior.
- Contraste compatible con una secuencia **sensible a líquido con supresión grasa** (tipo STIR / T2 con saturación grasa): líquido cefalorraquídeo brillante, grasa oscura. **[VERIFICAR]** en el artículo de Gut et al.
- La articulación se ve como una **línea oscura delgada** (pocos píxeles de ancho) entre sacro e ilíaco, a ambos lados.
- La articulación **no aparece en todos los cortes**: se ve en la parte anterior y media del volumen y desaparece en los cortes más posteriores. Estimación gruesa: entre la mitad y dos tercios de los cortes. El número exacto sale de tu anotación.
- Algunos volúmenes muestran zonas hiperintensas extensas junto a la articulación (p. ej. SIJ_2), que cambian la apariencia local y harán más difícil delimitarla.
- El campo de visión y el encuadre varían entre pacientes → la aumentación de escala y traslación está justificada.

**Pendiente [VERIFICAR]**

- [ ] Secuencia y parámetros de adquisición (artículo de Gut et al.).
- [ ] Espaciado en plano y grosor de corte. Sin ellos, las distancias se reportan en **píxeles** y solo **dentro del plano**.
- [ ] Lateralidad (¿la izquierda de la imagen es la derecha del paciente?). Sin cabecera no se puede saber → otra razón para usar **una sola clase binaria**.
- [ ] Número exacto de cortes con articulación por volumen (lo obtienes al anotar).
- [ ] Todos los pacientes tienen sacroileítis: el modelo nunca verá articulaciones sanas. Limitación de representatividad para el informe.

**Sobre los datos de rodilla [EXTRA, baja prioridad]**
- 12 volúmenes (6 pacientes × pre/poscontraste), 448 × 448, sin máscaras.
- Único uso razonable: preentrenar el encoder de forma no supervisada (autocodificador, S6) antes de la U-Net. Es otra anatomía y otro contraste; solo vale la pena si sobra tiempo, y debe compararse contra el encoder de ImageNet.

### 2.3 Carga de los `.raw`

Razonamiento (ya comprobado con tus 9 archivos):
1. El archivo es un bloque plano de enteros sin cabecera, así que la forma sale del nombre.
2. Big-endian de 16 bits → `dtype='>u2'` en NumPy.
3. Se valida que `tamaño = ancho × alto × cortes`.
4. El orden de ejes es `(cortes, alto, ancho)`.
5. La normalización usa solo vóxeles > 0 por la banda negra inferior.

```python
import re, pathlib
import numpy as np

def load_raw(path):
    """type_patientNo_width_height_slicesNo_bytesPerPixel_.raw -> (id, volumen [cortes, alto, ancho])"""
    nums = [int(n) for n in re.findall(r"\d+", pathlib.Path(path).stem)]
    pid, w, h, n, bpp = nums[-5:]
    assert bpp == 2
    vol = np.fromfile(path, dtype=">u2")            # big-endian, 2 bytes por píxel
    assert vol.size == w * h * n, f"Tamaño inesperado: {vol.size} vs {w*h*n}"
    return pid, vol.reshape(n, h, w)

def normalizar(vol, p_lo=0.5, p_hi=99.5):
    """Recorte por percentiles calculados sobre vóxeles > 0 y escala a [0, 1], por volumen."""
    v = vol.astype(np.float32)
    lo, hi = np.percentile(v[v > 0], [p_lo, p_hi])
    return np.clip((v - lo) / (hi - lo + 1e-8), 0.0, 1.0)

def a_rgb8(corte_norm):
    """Corte normalizado [0, 1] -> imagen RGB de 8 bits para SAM / MedSAM."""
    c = (corte_norm * 255).astype(np.uint8)
    return np.stack([c, c, c], axis=-1)
```

**Truco para anotar en 3D Slicer / ITK-SNAP [EXTRA]:** crea una cabecera NRRD separada (`.nhdr`) que apunte al `.raw`; así no conviertes nada a mano:

```text
NRRD0004
type: ushort
dimension: 3
sizes: 400 400 <cortes>
endian: big
encoding: raw
data file: <nombre_del_archivo>.raw
```

### 2.4 EDA mínimo que debe aparecer en el informe

- Tabla por volumen (la de la sección 2.2 ya te da dimensiones e intensidades; añade n.º de cortes con articulación).
- Mosaico de cortes centrales de los 9 volúmenes (deja ver la heterogeneidad).
- Histogramas de intensidad por volumen (justifica la normalización).
- Después de anotar: **fracción de píxeles de articulación** por volumen (cuantifica el desbalance) y tamaño de la estructura en píxeles.

---

## 3. Mapa: material del curso → uso en el proyecto

| Fuente | Qué viste | Cómo se usa aquí |
|---|---|---|
| S2–S3, Lab 1–2 | Entrenamiento, sobreajuste, hold-out vs. validación cruzada, regularización L1/L2, dropout, early stopping, inicialización He, `keras_tuner` | Esquema de validación; diagnóstico con curvas train/val; búsqueda de hiperparámetros **acotada** |
| S4–S5, Lab 3–4 | CNN, batch normalization, aumentación, transfer learning (congelar → fine-tuning) con ResNet50V2 | BatchNorm en la U-Net; aumentación; **encoder preentrenado** entrenado en dos fases |
| S6, Lab 5.1 | Encoder-decoder, **U-Net**, BCE y Dice loss, IoU, few-shot, modelos fundacionales (SAM/MedSAM citados) | Línea base de segmentación; **código reutilizable** |
| S6 (proyecto ejemplo) | U-Net con encoder **VGG16** de Keras | Precedente directo para tu variante con encoder preentrenado |
| S12, Lab 9 | ViT, DINOv2, SAM/SAM 2/SegGPT, SegFormer | Entender cómo funciona SAM (encoder ViT + prompts); SAM 2 para propagar entre cortes |
| S13, Lab 10 | VAE/GAN/difusión | Baja prioridad: aumentación generativa con 9 volúmenes es arriesgada |
| S14, Lab 11 | **SAM promptable** (punto/caja), `iou_scores`, composición de modelos fundacionales, "debe medirse en lugar de asumirse" | **Código de SAM reutilizable**; idea de componer U-Net → caja → SAM |

### 3.1 Qué reutilizar del Lab 5.1 y qué **debes cambiar**

| En el laboratorio | En el proyecto |
|---|---|
| Split por porcentaje de imágenes (70/15/15) | **Split por paciente**. Un split por cortes es fuga de datos |
| 3 clases, `softmax`, `sparse_categorical_crossentropy` | 1 canal, `sigmoid`, pérdida **Dice + BCE** |
| `dice_coef` promedia las 3 clases (incluye fondo) y se calcula por lote | Dice **solo de la articulación**, **por paciente** (volumen completo) |
| Exactitud de píxel como métrica | No usarla para decidir: con una estructura pequeña estará cerca de 1 aunque el modelo no segmente nada |
| Sin aumentación, sin BatchNorm, filtros 16→128, entrada 160×160 | Añadir BatchNorm + aumentación; resolución suficiente para no borrar la articulación |
| `EarlyStopping(val_loss, patience=5)` con el conjunto de validación | Early stopping con un **volumen interno de validación**, nunca con el de prueba |
| `rmsprop`, 20 épocas | Adam/AdamW con LR ~1e-3 a 1e-4 y `ReduceLROnPlateau` (Lab 3–4) |
| Resize de máscara con `nearest` | Mantenerlo: nunca interpoles máscaras con bilinear |

### 3.2 Qué reutilizar del Lab 11 (SAM)

- La función `segmentar(img, punto=None, caja=None)` con `facebook/sam-vit-base` sirve casi tal cual.
- SAM propone **3 máscaras** y el lab toma la de mayor `iou_scores`. Guarda las 3 y el puntaje: lo necesitas en la sección 5.3.
- SAM espera RGB de 8 bits: convierte cada corte (recorte de percentiles → 0–255 → replicar a 3 canales).
- Lección del lab que aplica directo: los errores de modelos compuestos se acumulan y el efecto de cada paso **se mide**.

---

## 4. Decisión previa a todo: el criterio de anotación

**Por qué va primero:** la ASI es una estructura delgada. Con estructuras delgadas, 1–2 píxeles de diferencia en el borde tumban el Dice. Tu definición de la máscara fija el techo de la métrica y la utilidad clínica.

| Opción | Qué incluye | Ventaja | Desventaja |
|---|---|---|---|
| A. Espacio articular | Solo la línea/hendidura articular | Anatómicamente estricta | Dice bajo e inestable; SAM la segmenta mal; difícil de corregir |
| B. Región articular | Espacio + banda de hueso subcondral sacro e ilíaco | Más robusta; es donde aparece el edema, útil como "insumo para análisis posteriores" | Hay que fijar el ancho de la banda con una regla explícita |
| C. Huesos (sacro + ilíacos) y derivar la articulación | Estructuras grandes | SAM funciona mejor con objetos compactos | Cambia el objetivo; la articulación se obtiene por posprocesamiento |

**Lo que muestran tus datos:** a 400 × 400 la hendidura articular es una línea de pocos píxeles de ancho. Con la opción A, un error de 1 píxel en el borde ya cuesta una fracción grande del Dice, y SAM tiende a segmentar regiones compactas (un hueso), no líneas.

**Recomendación:** opción **B**, acordada con la FSFB, salvo que el experto indique otra. Si eliges A, anticipa en el informe que el Dice será bajo por construcción y apóyate más en métricas de distancia.

**El documento de criterio debe fijar (1 página, con figuras):**
- Límites superior, inferior, anterior y posterior de la estructura.
- Qué cortes se anotan (desde/hasta dónde es visible).
- Porción ligamentosa vs. cartilaginosa: ¿se incluye?
- Izquierda y derecha: ¿una sola clase o dos? (sugerencia: **una clase binaria**; la lateralidad se recupera con componentes conexas)
- Qué hacer con volumen parcial, artefactos, fusiones/anquilosis.
- 3–5 ejemplos "correcto / incorrecto".

---

## 5. Pipeline recomendado, fase por fase

```mermaid
flowchart LR
    A[.raw 9 volúmenes] --> B[Preparación y EDA]
    B --> C[Criterio de anotación]
    C --> D[SAM / MedSAM con prompts]
    D --> E[Corrección manual + registro de esfuerzo]
    E --> F[Máscaras finales]
    F --> G[U-Net 2D / 2.5D con LOPO]
    G --> H[Métricas por paciente y estabilidad]
    H --> I[Modelo final]
    I -.opcional.-> J[Cohorte FSFB]
```

### 5.1 Fase 0 — Preparación

- Cargar `.raw` → guardar como `.npy`/NIfTI con un `manifest.csv` (id de paciente, dimensiones, ruta).
- **Normalización por volumen** con la función `normalizar` de la sección 2.3 (percentiles sobre vóxeles > 0). Las escalas difieren hasta ~5 veces entre pacientes, así que no uses estadísticas globales.
- Orientación: los 9 volúmenes se ven con la misma orientación en plano **[VERIFICADO visualmente]**.
- Tamaño de entrada: **400 × 400 nativo** con 4 niveles de *pooling*, o relleno a 416 / recorte a 384 para 5 niveles. **No** reduzcas a 160 × 160 como en el Lab 5.1: la articulación mide pocos píxeles de ancho y desaparecería.
- Alternativa a evaluar: recortar una ROI central que excluya la banda negra inferior y los bordes laterales (menos fondo → menos desbalance).
- Fija semillas y versiones; todo el preprocesamiento en funciones, no en celdas sueltas.

### 5.2 Fase 1 — Máscaras iniciales con SAM / MedSAM

**Conceptos clave**
- **SAM**: acepta puntos, cajas y máscaras; entrenado con imágenes naturales.
- **MedSAM**: SAM ajustado con imágenes médicas; diseñado para **prompt de caja**. Repositorio oficial: `bowang-lab/MedSAM` **[VERIFICAR checkpoint y preprocesamiento exigido]**.
- **SAM 2 / MedSAM2**: trata los cortes como fotogramas de video; anotas un corte y **propaga** al resto del volumen **[EXTRA, opcional]**.
- SAM no sabe *qué* es el objeto, solo *dónde termina* (Lab 11): toda la semántica la pone tu prompt.

**Experimento de prompts (pequeño, pero es un resultado del proyecto)**

| Variante | Prompt | Qué mide |
|---|---|---|
| P1 | Caja por articulación (izq. y der. por separado) | Configuración estándar |
| P2 | 1 punto positivo por articulación | Costo mínimo de interacción |
| P3 | Caja + puntos positivos/negativos | Mejor caso interactivo |
| P4 | Una sola caja para ambas articulaciones | Sensibilidad al diseño del prompt |

- Córrelo con **SAM** y con **MedSAM** sobre un **subconjunto piloto**: 2 volúmenes de escalas distintas (p. ej. SIJ_1, el más oscuro, y SIJ_9), solo en cortes con articulación.
- SAM reescala internamente a 1024 px: tus cortes de 400 px se amplían ~2.5×, lo que ayuda con la estructura delgada. Prueba también pasarle un **recorte** alrededor de cada articulación en lugar del corte completo.
- Elige la combinación con menor esfuerzo de corrección y úsala para el resto.
- Prueba la **sensibilidad**: desplaza/escala la caja ±5–10 % y mira cuánto cambia la máscara.
- Guarda siempre: prompt usado, las 3 máscaras candidatas, `iou_scores`.

### 5.3 Fase 2 — Corrección y cuantificación del esfuerzo

**Herramienta:** 3D Slicer, ITK-SNAP o napari **[EXTRA]**. Guarda **dos versiones** de cada máscara: `inicial_SAM` y `corregida`. Sin la inicial no puedes cumplir el objetivo 2.

**Indicadores de corrección (por corte, por volumen y global)**

| Indicador | Definición | Lectura |
|---|---|---|
| Dice(inicial, corregida) | Solapamiento entre SAM y la versión final | Alto = poca corrección |
| % de píxeles añadidos | \|corregida − inicial\| / \|corregida\| | SAM subsegmentó |
| % de píxeles eliminados | \|inicial − corregida\| / \|inicial\| | SAM sobresegmentó |
| HD95 / distancia media de superficie | Entre contornos inicial y corregido | Magnitud del error de borde |
| % de cortes aceptados sin editar | Dice = 1 | Utilidad directa |
| % de cortes rehechos | Dice < umbral (p. ej. 0.5) | Casos donde SAM no ayudó |
| Tiempo por corte | Cronometrado | Costo real |
| N.º de interacciones | Clics / trazos | Costo real |

**Tres controles que elevan mucho la calidad del informe [EXTRA]**
1. **Línea base manual:** anota desde cero un subconjunto (p. ej. 1 volumen completo, 18–24 cortes) **sin ver SAM** y cronometra. Con 181 cortes en total, esto es ~10 % del conjunto: asumible. Sin esto no puedes afirmar que SAM "ahorra" tiempo.
2. **Variabilidad intra-anotador:** reanota ese mismo subconjunto 1–2 semanas después. El Dice entre tus dos pasadas es el **techo humano**: un modelo con Dice cercano a ese valor ya está en el límite del ruido de anotación.
3. **¿`iou_scores` de SAM predice el esfuerzo de corrección?** Correlación (Spearman) entre el IoU estimado por SAM y el Dice(inicial, corregida). Si correlaciona, sirve para priorizar qué cortes revisar.

**Sesgo que debes declarar:** las máscaras corregidas heredan el "estilo" de SAM (sesgo de anclaje), así que evaluar la U-Net contra ellas puede ser optimista. El subconjunto anotado sin SAM es tu contraste.

**Revisión experta (si hay apoyo de la FSFB):** muestra aleatoria estratificada por paciente; registra % de máscaras aceptadas / con cambios menores / con cambios mayores.

### 5.4 Fase 3 — U-Net

**Línea base (B0):** U-Net 2D del Lab 5.1 con los cambios de la tabla 3.1. Primero haz que funcione de extremo a extremo; después mejora.

**Prueba de cordura obligatoria:** sobreajusta 1 volumen. Si la red no puede memorizar un volumen (Dice de entrenamiento ≈ 1), hay un error en datos, pérdida o métricas.

**Mejoras, en orden de valor esperado**

| # | Cambio | Por qué | Origen |
|---|---|---|---|
| 1 | Pérdida **Dice + BCE** | BCE sola se sesga al fondo con estructuras pequeñas | S6 |
| 2 | **BatchNorm** + inicialización He | Estabilidad con pocos datos | S3, S5 |
| 3 | **Aumentación** geométrica e intensidad | Principal defensa con 9 volúmenes | S5, Lab 3 |
| 4 | **Muestreo** que favorezca cortes/parches con articulación (conservando algunos vacíos) | Desbalance | [EXTRA] |
| 5 | **2.5D**: cortes `[i-1, i, i+1]` como 3 canales, predice el central | Contexto entre cortes sin el costo de 3D. En tus datos los cortes vecinos difieren bastante, así que puede ayudar poco o nada: mídelo | Enunciado |
| 6 | **Encoder preentrenado** (ResNet/VGG de ImageNet), congelar → fine-tuning con LR bajo | Transfer learning | S5, Lab 4, S6 |
| 7 | **Posprocesamiento**: conservar las 2 componentes conexas 3D mayores, rellenar huecos | Elimina falsos positivos lejanos | [EXTRA] |
| 8 | Aumentación en inferencia (flip) y *ensemble* de los modelos de los folds | Reduce varianza | [EXTRA] |

**Combinación 5 + 6:** el 2.5D con 3 cortes da exactamente 3 canales, lo que encaja con encoders preentrenados en RGB sin modificar la primera capa.

**Aumentación recomendada (misma transformación a imagen y máscara; máscara con `nearest`)**
- Rotación ±10–15°, escala 0.9–1.1, traslación pequeña.
- Deformación elástica suave.
- Brillo/contraste/gamma, ruido gaussiano leve.
- Flip horizontal: razonable porque la anatomía es bilateral y la clase es binaria. **No** lo uses si separas izquierda/derecha como clases.
- Evita flips verticales y rotaciones grandes: producen anatomía imposible.

**Construcción de la entrada 2.5D**

```python
def stack_25d(vol, i, k=1):
    """Devuelve [alto, ancho, 2k+1] con los cortes vecinos; replica los bordes del volumen."""
    idx = np.clip(np.arange(i - k, i + k + 1), 0, vol.shape[0] - 1)
    return np.stack([vol[j] for j in idx], axis=-1)
```

**Pérdida Dice + BCE (Keras, salida sigmoide de 1 canal)**

```python
import tensorflow as tf

def dice_loss(y_true, y_pred, eps=1e-6):
    y_true = tf.cast(y_true, tf.float32)
    inter = tf.reduce_sum(y_true * y_pred, axis=[1, 2, 3])
    den = tf.reduce_sum(y_true + y_pred, axis=[1, 2, 3])
    return 1.0 - tf.reduce_mean((2.0 * inter + eps) / (den + eps))

def dice_bce(y_true, y_pred):
    bce = tf.reduce_mean(tf.keras.losses.binary_crossentropy(tf.cast(y_true, tf.float32), y_pred))
    return bce + dice_loss(y_true, y_pred)
```

**Hiperparámetros: qué mover y qué no**
- Mover (pocos valores cada uno): LR, n.º de filtros base (16/32), dropout (0–0.3), peso Dice/BCE, tamaño de entrada.
- No hagas una búsqueda grande con `keras_tuner`: con 9 pacientes terminas ajustando al ruido de validación. Máximo ~8–12 configuraciones, definidas **antes** de mirar resultados.

**Framework:** SAM en PyTorch/Hugging Face (Lab 11). La U-Net puede ir en Keras (Lab 5.1) o PyTorch. Elige uno para el entrenamiento y mantenlo; comunica las dos etapas por archivos de máscaras.

### 5.5 Fase 4 — Validación (la parte que más cuida el enunciado)

**Esquema recomendado: leave-one-patient-out (LOPO), 9 particiones**

Razonamiento:
1. Con 9 volúmenes (181 cortes), un hold-out único deja 1–2 pacientes de prueba: el resultado depende de cuáles tocaron. En LOPO cada modelo entrena con 7 volúmenes (~140 cortes), valida con 1 y prueba con 1.
2. LOPO usa cada paciente como prueba exactamente una vez → 9 valores de Dice, uno por paciente.
3. Dentro de cada partición, de los 8 de entrenamiento aparta **1 como validación interna** (early stopping, umbral). El paciente de prueba no se toca hasta el final.
4. Alternativa más barata: `GroupKFold` de 3 particiones (6 train / 3 test). Menos cómputo, estimación más pesimista.

```python
PACIENTES = sorted(volumenes.keys())            # 9 ids
resultados = []
for k, test_id in enumerate(PACIENTES):
    resto = [p for p in PACIENTES if p != test_id]
    val_id = resto[k % len(resto)]              # validación interna rotativa
    train_ids = [p for p in resto if p != val_id]

    modelo = entrenar(train_ids, val_id)        # early stopping SOLO con val_id
    pred = predecir_volumen(modelo, test_id)    # volumen completo, con posprocesamiento
    resultados.append({"paciente": test_id, **metricas_3d(pred, mascaras[test_id])})
```

**Reglas anti-fuga (lista de verificación)**
- [ ] Ningún corte del paciente de prueba en entrenamiento ni en validación interna.
- [ ] En 2.5D, los cortes vecinos son del mismo paciente (se cumple si divides por paciente).
- [ ] Normalización calculada por volumen, no con estadísticas que incluyan el de prueba.
- [ ] Early stopping, umbral de binarización y posprocesamiento se ajustan con la validación interna.
- [ ] Hiperparámetros **no** elegidos mirando el Dice de prueba de LOPO. Si los eliges así, dilo explícitamente y trata el número como optimista.
- [ ] Mismas particiones y mismas semillas para todas las configuraciones comparadas.

**Estabilidad**
- Repite la configuración base y la finalista con **3 semillas**. Separa dos fuentes de variación: entre pacientes y entre semillas.
- **Curva de aprendizaje [EXTRA]:** entrena con 2, 4, 6 y 8 volúmenes y grafica Dice vs. n. Si la curva sigue subiendo, el límite es la cantidad de datos, no la arquitectura.

### 5.6 Fase 5 — Modelo final y FSFB (opcional)

- **Modelo final:** *ensemble* de los 9 modelos de LOPO, o reentrenar con los 9 volúmenes usando el número de épocas fijado en la validación. Decláralo.
- **Aplicación a FSFB:** mismo preprocesamiento, **sin** reentrenar ni ajustar umbrales con esos datos.
- **Con máscaras de referencia:** mismas métricas por paciente; compara contra el Dice de LOPO y discute la caída por cambio de escáner/protocolo.
- **Sin máscaras:** revisión visual con escala fija (aceptable / corrección menor / corrección mayor / fallo), tasa de fallos y patrones de error. Sin Dice.
- **Datos de pacientes:** respeta el protocolo institucional. No subas imágenes de la FSFB a Colab ni a servicios externos sin autorización explícita.

---

## 6. Matriz de experimentos (priorizada)

| ID | Experimento | Compara | Prioridad |
|---|---|---|---|
| A1 | SAM vs. MedSAM × tipo de prompt (piloto) | Esfuerzo de corrección | **Imprescindible** |
| A2 | Esfuerzo de corrección en los 9 volúmenes | — | **Imprescindible** |
| A3 | Línea base manual + intra-anotador en subconjunto | Tiempo y techo humano | Recomendado |
| B0 | U-Net 2D base, LOPO | — | **Imprescindible** |
| B1 | B0 + Dice+BCE + BatchNorm + aumentación | vs. B0 | **Imprescindible** |
| B2 | B1 en 2.5D (3 cortes) | vs. B1 | **Imprescindible** (el enunciado lo nombra) |
| B3 | B2 + encoder preentrenado | vs. B2 | Recomendado |
| B4 | Mejor + posprocesamiento | con/sin | Recomendado |
| B5 | Entrenar con máscaras SAM **sin corregir** | vs. corregidas | Recomendado: mide cuánto aporta la corrección |
| C1 | SAM/MedSAM con caja "oráculo" tomada de la máscara final | vs. U-Net | Recomendado: techo del enfoque promptable |
| C2 | U-Net → caja automática → MedSAM refina | vs. U-Net sola | Opcional (composición estilo Lab 11) |
| C3 | Curva de aprendizaje 2/4/6/8 volúmenes | — | Opcional |
| C4 | 2.5D con 5 cortes; SAM 2 propagando entre cortes | — | Opcional |
| C5 | nnU-Net como referencia externa **[EXTRA]** | vs. tu mejor | Solo si sobra tiempo |

**Regla:** cambia **una cosa a la vez** respecto a la configuración anterior. Si cambias tres y mejora, no sabes cuál fue.

**Mínimo viable si el tiempo aprieta:** A1 (reducido) → A2 → B0 → B1 → B2, todo con LOPO y la tabla de métricas de la sección 7.

---

## 7. Métricas

### 7.1 Cómo calcular Dice sin inflarlo

- **Por paciente:** junta todos los cortes del volumen y calcula un solo Dice 3D. Luego promedia los 9.
- **Solo la clase articulación.** No promedies con el fondo.
- **No promedies Dice por corte** como métrica principal: los cortes vacíos dan Dice indefinido o 1 (con suavizado) y distorsionan la media.
- Si reportas Dice por corte, hazlo solo en cortes con articulación y trata los vacíos aparte (tasa de falsos positivos en cortes vacíos).

```python
def dice_3d(pred, gt, eps=1e-8):
    pred, gt = pred.astype(bool), gt.astype(bool)
    den = pred.sum() + gt.sum()
    return 1.0 if den == 0 else 2.0 * (pred & gt).sum() / (den + eps)
```

### 7.2 Tabla de métricas

| Métrica | Qué responde | Rol |
|---|---|---|
| **Dice 3D por paciente** | Solapamiento global | **Principal** (exigida) |
| IoU (Jaccard) | Igual que Dice, más estricta | Complementaria (vista en S6) |
| **HD95** | Peor error de borde, robusto a atípicos | Complementaria clave en estructuras delgadas |
| Distancia media de superficie (ASSD) | Error de borde típico | Complementaria |
| Sensibilidad (recall) por píxel | ¿Cuánta articulación se pierde? | Diagnóstico: subsegmentación |
| Precisión por píxel | ¿Cuánto sobra? | Diagnóstico: sobresegmentación |
| Diferencia relativa de volumen | Sesgo sistemático de tamaño | Diagnóstico |
| Falsos positivos en cortes vacíos | ¿Inventa articulación? | Diagnóstico |
| Exactitud de píxel | — | **No usar** para decidir |

- Tus archivos no traen espaciado: calcula HD95 y ASSD **en 2D, corte a corte, en píxeles**, y promedia por paciente. Una distancia 3D mezclaría píxeles en plano con un grosor de corte desconocido y mucho mayor. Decláralo. Librerías: `medpy`, `MONAI`, `surface-distance` **[EXTRA]**.
- Si pred o referencia están vacías, HD95 no está definida: reporta esos casos aparte.

### 7.3 Qué reportar por cada configuración

| Columna | Detalle |
|---|---|
| Dice media ± DE entre pacientes | Los 9 valores de LOPO |
| Dice mediana [mín, máx] | Con n = 9 la media es sensible a un mal caso |
| Dice del peor paciente | Estabilidad |
| DE entre semillas | Ruido de entrenamiento |
| HD95 media ± DE | Complementaria |
| Recall / precisión | Tipo de error |
| N.º de parámetros y tiempo | Costo |

**Figuras recomendadas**
- Diagrama de puntos: Dice por paciente para cada configuración (con n = 9 se muestran los 9 puntos, no solo barras).
- Curvas train/val de pérdida y Dice para la configuración base y la final (diagnóstico de sobreajuste).
- Panel cualitativo: mejor, mediano y **peor** caso (imagen | referencia | predicción | mapa de error).
- Dice por posición de corte (los extremos de la articulación suelen fallar más).

### 7.4 Protocolo para escoger el mejor modelo

1. **Criterio primario, fijado de antemano:** mayor Dice 3D medio por paciente en LOPO.
2. **Comparación pareada:** diferencia de Dice paciente a paciente entre dos configuraciones. Cuenta en cuántos de los 9 mejora. Opcional: Wilcoxon de rangos con signo, declarando que con n = 9 la potencia es baja.
3. **Umbral de relevancia:** una diferencia menor que la DE entre semillas **no es una mejora**; es ruido.
4. **Desempates, en orden:** mejor peor-caso → menor DE entre pacientes → mejor HD95 → modelo más simple.
5. **Referencia humana:** compara con el Dice intra-anotador. Si el modelo ya está cerca, más ajuste solo aprende tu ruido de anotación.
6. **Honestidad del número final:** si la selección se hizo mirando el Dice de LOPO, ese Dice es optimista. La estimación limpia viene de la selección con validación interna o de la cohorte FSFB.

---

## 8. Errores frecuentes que dañan el resultado

| Error | Síntoma | Corrección |
|---|---|---|
| Partir por cortes y no por paciente | Dice de validación muy alto, sin relación con la realidad | Split por paciente siempre |
| Early stopping con el fold de prueba | Resultados optimistas | Validación interna |
| Dice promediado con el fondo o por lote | Dice > 0.9 con máscaras visiblemente malas | Sección 7.1 |
| BCE sola con estructura pequeña | Predice todo fondo; pérdida baja y Dice ≈ 0 | Dice + BCE, muestreo |
| Interpolar la máscara con bilinear | Bordes con valores intermedios | `nearest` |
| Reducir demasiado la resolución | La articulación queda de 1–2 píxeles | Recortar ROI en vez de reescalar |
| Aumentación distinta en imagen y máscara | La red no aprende | Misma transformación, misma semilla |
| No guardar la máscara inicial de SAM | No se puede cuantificar la corrección | Versionar inicial y corregida |
| Criterio de anotación que cambia sobre la marcha | Ruido en las etiquetas, Dice inestable | Escribir el criterio antes de anotar; reanotar los primeros casos al final |
| Búsqueda grande de hiperparámetros | Ganador distinto en cada corrida | Lista corta y predefinida |
| Concluir a partir de diferencias de 0.01 | Conclusiones que no se replican | Comparar contra la DE entre semillas |

---

## 9. Conceptos para repasar (en orden de impacto)

**Del curso**
- [ ] U-Net: encoder, decoder, skip connections, `Conv2DTranspose` (S6, Lab 5.1).
- [ ] Dice, IoU, BCE y Dice loss; relación Dice ↔ IoU (S6).
- [ ] Sobreajuste, hold-out vs. validación cruzada (S3).
- [ ] Regularización: L2, dropout, early stopping (S3–S4).
- [ ] Batch normalization: comportamiento en entrenamiento vs. inferencia; cuidado con lotes muy pequeños (S5).
- [ ] Aumentación de datos (S5, Lab 3).
- [ ] Transfer learning: congelar, descongelar, fine-tuning con LR bajo (S5, Lab 4).
- [ ] Modelos fundacionales vs. preentrenados; zero-shot, prompting (S6, S12).
- [ ] SAM: encoder ViT + codificador de prompts + decodificador de máscaras; salidas múltiples e IoU estimado (S12, S14, Lab 11).
- [ ] Composición de modelos fundacionales y acumulación de errores (Lab 11).

**Fuera del curso [EXTRA]**
- [ ] MedSAM: diferencias con SAM, por qué usa cajas, preprocesamiento.
- [ ] Segmentación 2D vs. 2.5D vs. 3D: compromiso contexto / datos / cómputo.
- [ ] Métricas de superficie: Hausdorff, HD95, ASSD.
- [ ] Validación agrupada (`GroupKFold`, leave-one-group-out) y validación anidada.
- [ ] Variabilidad inter e intra-observador en segmentación médica.
- [ ] Desbalance en segmentación: Tversky / focal como alternativas a Dice+BCE.
- [ ] Cambio de dominio en RM (escáner, protocolo, secuencia).
- [ ] Anatomía básica de la ASI en RM y qué secuencias se usan en sacroileítis (para hablar con la FSFB).

---

## 10. Estructura sugerida del informe

1. **Contexto y objetivo** (alcance: estructura anatómica, no diagnóstico).
2. **Datos**: descripción, EDA, limitaciones de representatividad.
3. **Criterio de anotación** (resumen + anexo con figuras).
4. **Anotación asistida**: SAM vs. MedSAM, prompts, **esfuerzo de corrección**.
5. **Modelo**: línea base, mejoras, justificación de cada una.
6. **Validación**: esquema LOPO, reglas anti-fuga.
7. **Resultados**: tabla de ablación, Dice por paciente, estabilidad, cualitativos, peor caso.
8. **Discusión**:
   - Respaldado por evidencia sólida (p. ej. diferencias consistentes en 8–9 de 9 pacientes y mayores que el ruido entre semillas).
   - Preliminar / exploratorio (todo lo de n pequeño, FSFB sin máscaras, experimentos con una sola semilla).
9. **Limitaciones**: 9 volúmenes (181 cortes), solo pacientes con sacroileítis, un anotador, sesgo de anclaje a SAM, sin espaciado físico ni lateralidad (archivos sin cabecera), una sola secuencia y un solo origen, sin validación clínica exhaustiva.
10. **Reproducibilidad**: repositorio, semillas, versiones, instrucciones para regenerar tablas.

**Estructura de repositorio sugerida**

```text
proyecto-asi/
├── data/            # raw (no versionar), procesados, manifest.csv
├── annotations/     # sam_inicial/, corregidas/, manual_subconjunto/, criterio.md
├── src/             # io.py, preprocess.py, sam_prompts.py, dataset.py, unet.py, metrics.py, lopo.py
├── notebooks/       # 01_eda, 02_sam_piloto, 03_correccion, 04_unet_lopo, 05_resultados
├── results/         # un CSV por experimento: config, semilla, paciente, métricas
└── README.md
```

Guarda **un CSV con una fila por (experimento, semilla, paciente)**. Todas las tablas y figuras se generan desde ahí; así comparar y escoger modelo es una operación de `pandas`, no de memoria.

---

## 11. Orden de trabajo sugerido

| Bloque | Tareas | Salida |
|---|---|---|
| 1 | Cargar datos y EDA (ya adelantado en 2.2); revisar el artículo de Gut et al. para secuencia y espaciado | Manifest + figuras de EDA |
| 2 | Criterio de anotación (con FSFB si es posible) | `criterio.md` |
| 3 | Piloto SAM vs. MedSAM × prompts en 2 volúmenes | Tabla A1 y elección de flujo |
| 4 | Anotar y corregir los 9 volúmenes registrando esfuerzo; subconjunto manual | Máscaras + tabla A2/A3 |
| 5 | B0 de extremo a extremo con LOPO; prueba de sobreajuste | Primera tabla de Dice por paciente |
| 6 | B1 → B2 → B3 → B4, una variación a la vez | Tabla de ablación |
| 7 | Semillas, B5, C1; selección según 7.4 | Modelo final |
| 8 | FSFB si está disponible; redacción | Informe |

El bloque 4 suele ser el más lento. No lo dejes esperando a tener la U-Net "perfecta": la línea base se puede programar y probar con los primeros 2–3 volúmenes anotados.

---

## 12. Fuentes

- Enunciado: *Propuesta de Proyecto ADL 2026-20 — Segmentación de la articulación sacroilíaca en RM mediante anotación asistida y redes convolucionales*.
- Presentaciones del curso MINE-4210, sesiones S1–S7 y S9–S14.
- [Repositorio del curso MINE_4210_ADL_202620](https://github.com/nicolastibata/MINE_4210_ADL_202620) — en especial `labs/Laboratorio_5/MINE_4210_ADL_202620_L5_1.ipynb` (U-Net) y `labs/Laboratorio_11/MINE_4210_ADL_202620_L11.ipynb` (SAM).
- [Knee and sacroiliac joints MRI scans — Mendeley Data](https://data.mendeley.com/datasets/425fcppvkn) (Gut, 2022, DOI 10.17632/425fcppvkn.1).
- [Gut et al. (2024), Use of superpixels for improvement of inter-rater and intra-rater reliability during annotation of medical images, Medical Image Analysis 94:103141](https://pesquisa.bvsalud.org/bvsiec/resource/pt/mdl-38489896).
- [U-Net: Convolutional Networks for Biomedical Image Segmentation](https://arxiv.org/abs/1505.04597) (citado en S6).
- [Segment Anything](https://arxiv.org/abs/2304.02643) y [SAM 2](https://arxiv.org/abs/2408.00714) (citados en S12).
