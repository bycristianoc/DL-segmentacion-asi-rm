# Análisis con Deep Learning 

Propuesta de Proyecto para el curso 

# **Segmentación de la articulación sacroilíaca en resonancia magnética mediante anotación asistida y redes convolucionales** 

# **1. Contexto y planteamiento del problema** 

La espondiloartritis axial es una enfermedad frecuentemente subdiagnosticada, en particular en pacientes jóvenes con dolor lumbar crónico de inicio temprano. La resonancia magnética de las articulaciones sacroilíacas es una herramienta importante para detectar signos de sacroileítis activa, pero su interpretación depende de la experiencia del observador. Por otra parte, la disponibilidad de datos públicos anotados en este dominio es limitada: se identificó un único conjunto de acceso abierto con RM de articulación sacroilíaca (Mendeley Data, Gut 2022), con nueve volúmenes con sacroileítis confirmada y sin máscaras de segmentación. El proyecto propone abordar esta limitación mediante un flujo de anotación asistida utilizando SAM o MedSAM, para generar máscaras iniciales de la articulación, que serán revisadas y corregidas siguiendo un criterio de anotación definido. Si se dispone de apoyo experto, este podrá utilizarse para revisar una muestra de las anotaciones, sin asumir una validación clínica exhaustiva de todas las máscaras. 

A partir de las máscaras corregidas se entrenará una red U-Net, o U-Net 2.5D, para segmentar automáticamente la articulación sacroilíaca en pacientes nuevos. El proyecto se concentra en la segmentación de la estructura anatómica y no en la detección directa de sacroileítis; la región segmentada puede servir como insumo para análisis diagnósticos posteriores. El trabajo permitirá estudiar tanto la utilidad de SAM/MedSAM como apoyo al proceso de anotación como el desempeño de una red de segmentación en un escenario con disponibilidad limitada de datos anotados. 

El proyecto se desarrollará en colaboración con la Fundación Santa Fe de Bogotá (FSFB), que aportará el contexto clínico y, hacia el final del semestre, una cohorte independiente para evaluar la estrategia desarrollada. 

# **2. Objetivos** 

**Objetivo general** . Evaluar un flujo de anotación asistida por SAM/MedSAM y segmentación mediante U-Net de la articulación sacroilíaca en resonancia magnética, en un escenario de disponibilidad limitada de datos anotados. 

# **Objetivos específicos** 

- Generar máscaras iniciales de la articulación sacroilíaca mediante SAM o MedSAM. 

- Cuantificar las correcciones requeridas sobre las máscaras generadas automáticamente. 

- Entrenar una red U-Net o U-Net 2.5D a partir de las máscaras corregidas. 

- Evaluar el desempeño y la estabilidad del modelo mediante un esquema de validación por paciente apropiado para muestras pequeñas. 

# **3. Desarrollo** 

Se utilizará el conjunto “Knee and sacroiliac joints MRI scans” disponible en Mendeley Data. El trabajo incluirá la preparación de las imágenes, la generación de máscaras con SAM/MedSAM, su corrección bajo un criterio de anotación documentado y el entrenamiento de una U-Net. Se registrará el nivel de corrección requerido por las máscaras iniciales como indicador de la utilidad del proceso de anotación asistida. Debido al reducido número de volúmenes, la separación entre entrenamiento y evaluación se realizará a nivel de paciente o volumen, evitando que cortes del mismo caso aparezcan en particiones diferentes. La evaluación reportará el desempeño promedio y su variabilidad entre particiones, utilizando Dice como métrica principal y, cuando resulte pertinente, métricas complementarias de segmentación. Los resultados deberán interpretarse considerando el riesgo de sobreajuste y la limitada representatividad del conjunto. Como resultado se espera un pipeline reproducible de anotación asistida y entrenamiento, junto con una evaluación crítica de su desempeño y limitaciones. 

# **Opcional. Validación externa con datos de la FSFB** 

Si la cohorte de la Fundación Santa Fe de Bogotá (FSFB) está disponible antes de finalizar el semestre y cuenta con segmentaciones de referencia suficientes para la evaluación, el modelo entrenado podrá aplicarse directamente a esos casos, sin adaptación adicional, para analizar su comportamiento ante posibles diferencias de adquisición, escáner o protocolo. Si no se dispone de máscaras de referencia, esta fase se limitará a un análisis exploratorio y no se reportarán métricas cuantitativas de segmentación. 

# **4. Fuente de los datos** 

“Knee and sacroiliac joints MRI scans”, Mendeley Data <u>(htps://datat .mendeley.com/datasets/425fcppvkn/). Para la validación opcional, cohorte de la</u> FSFB, sujeta al protocolo institucional en desarrollo. 

# **5. Consideraciones éticas y de calidad de los datos** 

Dado el tamaño reducido del conjunto de datos, los resultados deben interpretarse con precaución. El proyecto debe documentar las limitaciones de representatividad de los datos y la proporción de correcciones necesarias sobre las máscaras generadas por SAM, y distinguir entre conclusiones respaldadas por evidencia sólida y resultados preliminares o exploratorios. 

# **Referencias.** 

Gut, Daniel (2022). _Knee and sacroiliac joints MRI scans_ . Mendeley Data, Version 1. DOI: 10.17632/425fcppvkn.1. 

