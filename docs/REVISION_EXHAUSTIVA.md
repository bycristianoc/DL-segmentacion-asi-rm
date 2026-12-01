# Revisión exhaustiva — Segmentación de la articulación sacroilíaca en RM

Fecha: 1 de diciembre de 2026 · Sustentación: 2 de diciembre, 5:30 pm · Artículo: 4 de diciembre

**Escala:** 🔴 Crítico (sobreestima una conclusión o rompe el uso real) · 🟠 Importante · 🟡 Menor · 🟢 Fortaleza

---

## 1. Resumen ejecutivo

- **Veredicto:** proyecto completo, ordenado y reproducible; sus **conclusiones están sobreestimadas** en varios puntos.
- **Enfoque:** U-Net 2.5D es **adecuado con reservas**. El límite está en la referencia y en la evaluación, no en la arquitectura.
- **Métricas:** bien calculadas (las reproduje), pero insuficientes: un atlas **que no mira la imagen** logra Dice 0,61 frente a 0,64 de la U-Net.
- **App:** funciona y está bien redactada, pero con un NIfTI de `dcm2niix` (el que ella misma recomienda) **no encuentra nada**, y su «confianza alta» no es fiable.
- **Urgente 1:** `test-data/` **no está anonimizado**. No subirlo a ningún sitio y excluirlo de git.
- **Urgente 2:** en la sustentación, declarar que los casos de la demo se usaron para entrenar y que las máscaras se corrigieron con IA sin revisión humana.
- **Urgente 3:** corregir en las diapositivas «más estable», «MedSAM 0,94» y «24 %», y preparar la respuesta sobre la línea base.

---

## 2. Cumplimiento del enunciado

| Requisito | Evidencia | Estado | Comentario |
|---|---|---|---|
| Máscaras iniciales con SAM/MedSAM | `scripts/03_generate_initial_masks.py` | ✅ Cumple | Comparación cajas frente a clic como extra. |
| Corrección con criterio documentado | `data/prompts/corrections.json` | ⚠️ Parcial | Registro reproducible; criterio ambiguo y aplicado de forma desigual; nadie del equipo revisó las máscaras. |
| Cuantificar correcciones | `results/tables/annotation_effort.csv` | ⚠️ Parcial | La cifra mezcla conjuntos; no hay tiempo ni línea base manual. |
| U-Net / U-Net 2.5D | `scripts/05_train_cv.py` | ✅ Cumple | 2D, 2.5D y ablación. |
| Validación por paciente | `results/cv/25d/folds.json` | ✅ Cumple | Sin pacientes compartidos entre entrenamiento y prueba. |
| Dice, variabilidad, métricas complementarias | `results/tables/` | ✅ Cumple | Faltan línea base y métricas de borde útiles. |
| Interpretar sobreajuste y representatividad | Artículo §V | ⚠️ Parcial | Limitaciones reconocidas; no se midió el Dice de entrenamiento. |
| Pipeline reproducible | scripts numerados, 34 pruebas | ✅ Cumple | Las 34 pruebas pasan. No reentrené. |
| Validación externa FSFB (opcional) | — | ⚠️ Revisar | El artículo dice que no hubo cohorte, pero `test-data/` es un estudio FSFB que permite el análisis exploratorio previsto (§6). |

---

## 3. Evaluación por rúbrica

Las notas (1–5) son **mi estimación** sobre el material. No evalué a las personas exponiendo.

### Sustentación

| Criterio | Peso | Nota | Por qué | Qué la subiría |
|---|---|---|---|---|
| Problema | 20 % | 4,5 | Claro y con relevancia clínica. | Decir en una frase para qué sirve la región segmentada. |
| Solución | 25 % | 3,5 | Decisiones justificadas; no se cuenta que la anotación usó IA. | Declararlo y definir el criterio de anotación. |
| Resultados y análisis | 25 % | 3,0 | Métricas correctas; falta línea base y hay afirmaciones sin soporte. | Atlas, Dice de entrenamiento, errores visibles. |
| Demostración | 20 % | 3,0 | Funciona, pero con casos ya vistos. | Un caso realmente nuevo, o decirlo abiertamente. |
| Presentación y tiempo | 10 % | 3,5 | Notas ≈ 625 palabras (≈ 4,5 min) + demo ≈ 2 min: sobran unos 5 min. | Usar el margen en análisis y ensayar. |

**Promedio ponderado estimado: ≈ 3,5.**

### Despliegue

| Criterio | Peso | Nota | Por qué | Qué la subiría |
|---|---|---|---|---|
| Funcionalidad | 50 % | 3,0 | Formatos admitidos y errores bien manejados; falla con `dcm2niix`; sin DICOM. | Reorientar el NIfTI y leer series DICOM. |
| Interfaz para usuario final | 50 % | 3,8 | Lenguaje claro y autocontenida; confianza engañosa y jerga de formatos. | Quitar o recalibrar el semáforo; cargar DICOM. |

**Promedio estimado: ≈ 3,4.**

---

## 4. Hallazgos

### 4.1 Privacidad

### 🔴 H1. El estudio de `test-data/` no está anonimizado
- **Qué se observa:** los 211 DICOM contienen nombre, documento, fecha de nacimiento, sexo, edad, peso, institución, número de acceso, médico remitente y fecha del estudio, además de muchas etiquetas privadas. No hay marca de desidentificación.
- **Evidencia:** lectura con `pydicom` (solo se comprobó presencia; ningún valor se imprimió ni se copia aquí). Nunca estuvo en el historial de git, pero **`.gitignore` no lo excluye** y el remoto es un repositorio de GitHub.
- **Por qué importa:** un `git add .` publicaría datos de salud de una persona real.
- **Recomendación:** añadir `test-data/` y `*.dcm` a `.gitignore` hoy; avisar a quien entregó los datos; pedir versión anonimizada o anonimizar; confirmar la autorización antes de mostrar imágenes en público.
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí

### 4.2 Datos y anotación

### 🔴 H2. La referencia no es anotación experta y nadie del equipo la revisó
- **Qué se observa:** las máscaras son MedSAM + postproceso + correcciones propuestas con un asistente de IA. En 5 de 9 pacientes no se corrigió nada. 177 de 198 pares articulación-corte (89 %) son idénticos a MedSAM postprocesado.
- **Evidencia:** `README.md` («Criterio de anotación»); `docs/PENDIENTES_GRUPO.md` §6 («ningún integrante las ha revisado»); `docs/revision_mascaras.csv` vacío (18 filas); recálculo sobre `data/masks_ref`. El README dice «la revisión la hizo el equipo», lo que contradice el pendiente. El artículo declara «Los autores revisaron el código, los resultados y el texto».
- **Por qué importa:** todo el Dice mide parecido con MedSAM corregido, no exactitud anatómica. Si el equipo no revisó, la declaración y el README no deben sugerir lo contrario.
- **Recomendación:** revisar las 9 hojas `results/figures/qa/` (15–20 min), llenar el CSV y escribir exactamente quién hizo qué. Las diapositivas deben mencionar la IA.
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí

### 🔴 H3. El criterio de anotación parece aplicarse de forma desigual
- **Qué se observa:** en P5 se vaciaron los cortes posteriores 13–16 porque la interfaz «no es identificable». En P2 se conservaron cortes posteriores de aspecto parecido, donde la nota reconoce que la máscara «cubre sobre todo el lado ilíaco». En varios cortes de P2 el contorno queda a un solo lado de la línea articular, aunque el criterio pide sacro e ilion.
- **Evidencia:** `results/figures/qa/SIJ_2_qa.png`, `SIJ_5_qa.png`; `corrections.json`. Es una observación visual **no radiológica**.
- **Por qué importa:** el inicio y final de la articulación es justo donde la red más falla. Parte del error puede venir de la referencia.
- **Recomendación:** que un radiólogo vea P2 y P5; fijar una regla de inicio, fin y ancho con un dibujo.
- **Esfuerzo:** medio · **¿Antes del 2 dic?:** no (reconocerlo sí)

### 🟠 H4. El esfuerzo de anotación está mal expresado
- **Qué se observa:** «24 de 99 cortes (24 %)» divide cortes tocados (que incluyen 4 vaciados, fuera de los 99) entre cortes con articulación.
- **Evidencia:** recálculo: 20/99 cortes de la referencia (20 %) o 24/103 cortes con indicación (23 %).
- **Por qué importa:** numerador y denominador no son del mismo conjunto. Además no se midió tiempo ni se contó la revisión visual de los 198 pares, así que «101 interacciones frente a 198 contornos» no prueba ahorro.
- **Recomendación:** reportar «24 de 103 (23 %)» y decir que el ahorro de tiempo no se midió.
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí

### 🟢 F1. Correcciones registradas como operaciones
Reproducibles y auditables. Es el aporte más original: destacarlo.

### 4.3 Modelo

**Veredicto: adecuado con reservas.** Con 9 volúmenes de pocos cortes (18–24; el espaciado no se publica) y solo CPU, una U-Net con codificador preentrenado es una elección razonable y coincide con el enunciado. Las reservas son H5, H6 y la falta de comparación con nnU-Net. Reducir a 256×256 no explica el Dice: el techo por esa reducción es 0,94.

### 🔴 H5. Un atlas sin imagen casi iguala a la U-Net
- **Qué se observa:** promediar las máscaras de los 5 pacientes de entrenamiento (según la posición relativa del corte), **sin mirar la imagen del paciente de prueba**, logra:

| Método | Dice (9 pacientes) | U-Net menos método (IC 95 %) | U-Net mejor en | Wilcoxon p |
|---|---|---|---|---|
| U-Net 2.5D | 0,644 | — | — | — |
| Atlas, voto ≥ 2 de 5 | 0,606 | +0,038 (−0,008 a 0,088) | 6/9 | 0,16 |
| Atlas, voto ≥ 3 de 5 | 0,564 | +0,080 (0,04 a 0,13) | 8/9 | 0,008 |
| U-Net sin ImageNet | 0,498 | — | — | — |

- **Evidencia:** análisis propio sobre `data/masks_ref` y las mismas particiones. El umbral del atlas no se eligió en validación; se muestran ambos.
- **Por qué importa:** gran parte del 0,64 se explica porque la articulación aparece siempre en el mismo lugar. Con el mejor atlas no se demuestra que la red lo supere (en P7, P8 y P9 el atlas gana). La red sin ImageNet queda por debajo de ambos: parece **no haber entrenado bien**.
- **Recomendación:** incluir esta línea base. Redactar: «la U-Net supera modestamente a un prior de posición».
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí

### 🟠 H6. Parada temprana con un paciente: al menos un modelo quedó corto
- **Qué se observa:**

| Partición | Mejor época | Dice entrenamiento | Dice validación | Dice prueba |
|---|---|---|---|---|
| 1 | 22 (de 30, tope) | 0,84 | 0,74 | 0,64 |
| 2 | 15 | 0,78 | 0,67 | 0,67 |
| 3 | 7 | 0,70 | 0,65 | 0,62 |

- **Evidencia:** pesos de `app/model/` evaluados sobre sus particiones; `results/cv/25d/*/history.csv`. En la partición 1 hubo una caída de 0,62 en el Dice de validación entre épocas.
- **Por qué importa:** la partición 3 parece subajustada (ni siquiera aprende bien sus datos). El análisis atribuye el error a la referencia y a la anatomía sin descartar esto.
- **Recomendación:** presentar la tabla. Después: más épocas, mínimo de épocas antes de parar o validación con 2 pacientes.
- **Esfuerzo:** medio · **¿Antes del 2 dic?:** solo la tabla

### 4.4 Evaluación y métricas

Reproduje las cifras principales: Dice 0,6436 ± 0,0375, IoU 0,4755, sensibilidad 0,722, precisión 0,596, HD95 30,8 px, especificidad por corte 0,692. README, artículo y diapositivas coinciden en ellas.

### 🔴 H7. La figura de resultados muestra articulaciones omitidas y el texto no lo dice
- **Qué se observa:** en el «mejor» (P1) y el «peor» (P3) paciente, la red **no marca nada** en la articulación izquierda del corte mostrado (0 píxeles frente a 3.424 y 2.412 de referencia). En total omite 11 de 198 pares articulación-corte.
- **Evidencia:** `results/figures/fig_unet_examples.png`; recálculo sobre `pred_*.npz`. La diapositiva 7 dice «La red reproduce la banda periarticular».
- **Por qué importa:** un jurado lo ve en la pantalla. La sensibilidad por corte de 0,981 lo oculta porque basta con detectar un lado.
- **Recomendación:** decirlo: «falla un lado completo en 11 de 198, sobre todo en los extremos». Reportar la sensibilidad por articulación-corte (187/198 = 0,94).
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí

### 🔴 H8. La «confianza» está inflada y alimenta el semáforo de la app
- **Qué se observa:** en prueba (modelos individuales) la confianza media fue 83–93 %, es decir, siempre «Alta», mientras la precisión fue 0,50–0,76. De los vóxeles con probabilidad 0,8–0,9 solo acierta el 45 %; por encima de 0,9, el 71 %.
- **Evidencia:** `results/tables/calibration_25d.csv`; `app/sij_infer.py:180,190-191`. El artículo lo admite; la app no (`app/app.py:247`).
- **Por qué importa:** el médico lee «Alta (84 %)» como «84 % correcto». Es el mayor riesgo para el usuario.
- **Recomendación:** hoy, decir en la ayuda y en la sustentación que es una señal relativa y no un porcentaje de acierto. Después, quitar el número o calibrarlo y fijar umbrales con datos.
- **Esfuerzo:** bajo (texto) / medio (calibrar) · **¿Antes del 2 dic?:** sí (texto)

### 🟠 H9. Faltan métricas que digan si sirve para el propósito
- **Qué se observa:** por articulación, HD95 ≈ 16,7 px con bandas de 23–33 px de ancho. Dice de superficie: 0,24 a 2 px y 0,47 a 5 px. El tamaño predicho tiene un error medio de +26 % por lado (error absoluto 34 %; rango −24 % a +107 %).
- **Evidencia:** análisis propio sobre `pred_*.npz`.
- **Por qué importa:** como región de interés para medir edema, el borde y el tamaño aún no son fiables. La app muestra volúmenes con un decimal sin advertirlo. El HD95 de 30,8 px junta ambas articulaciones y se dispara cuando falta un lado.
- **Recomendación:** añadir error de volumen, HD95 por articulación y detección por articulación-corte. Definir qué desempeño sería suficiente.
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** mencionarlo

### 🟡 H10. Estadística con n = 9
Los IC y Wilcoxon son exploratorios y así se dice. La excepción es «2.5D más estable» (ver §5).

### 🟢 F2. Buenas prácticas
Partición por paciente, mismas particiones para comparar, normalización por volumen sin fuga, umbral fijado de antemano según el texto, análisis de sensibilidad, calibración y TTA reportados aunque no favorecen.

### 4.5 App — funcionalidad

| Prueba | Resultado |
|---|---|
| 34 pruebas `pytest` | ✅ pasan |
| 3 casos de ejemplo | ✅ ≈ 1–2 s cada uno en este equipo |
| Pulsar «Analizar» sin archivo | ✅ mensaje claro |
| PDF | ✅ mensaje claro |
| `.dcm` | ✅ mensaje que pide convertir |
| DICOM sin extensión | ⚠️ mensaje genérico |
| Rodilla, ruido, fotografía | ✅ no marca nada |
| FSFB convertido con SimpleITK | ✅ marca ambas articulaciones |
| FSFB convertido con `dcm2niix` | ❌ no marca nada |

### 🔴 H11. La app ignora la orientación del NIfTI
- **Qué se observa:** el mismo estudio coronal STIR da 14 de 25 cortes con SimpleITK y **0 de 25** con `dcm2niix`, porque este guarda la imagen volteada verticalmente. Igual ocurre en T1 y T2. El mensaje al usuario dice solo «No se encontró la articulación».
- **Evidencia:** `app/sij_infer.py:75` (transpone sin leer la matriz de orientación); `:97-98` recomienda `dcm2niix`. Un ejemplo volteado a mano también da 0. No probé exportar desde 3D Slicer.
- **Por qué importa:** rompe el flujo que la propia app indica. Es la falla funcional más grave.
- **Recomendación:** reorientar a los ejes `('L','I','P')` con `nibabel.orientations` antes de transponer. **Verificado** con las series 0, 2 y 4: ambas conversiones quedan idénticas. Cuidado: los ejemplos NIfTI declaran `('R','A','S')` ficticio; hay que regenerarlos o tratarlos como sin orientación. Añadir una prueba. Si no se alcanza, cambiar el mensaje y quitar «dcm2niix».
- **Esfuerzo:** bajo-medio · **¿Antes del 2 dic?:** sí

### 🔴 H12. La demo usa casos con los que se entrenó el modelo
- **Qué se observa:** la app promedia 3 modelos; cada paciente fue entrenamiento o validación de 2.

| Ejemplo | Dice con el ensamble (app) | Dice sin haberlo visto |
|---|---|---|
| SIJ_3 | 0,74 | 0,59 |
| SIJ_6 | 0,82 | 0,68 |
| SIJ_9 | 0,87 | 0,63 |
| Media de los 9 | 0,79 | 0,64 |

- **Evidencia:** `app/model/config.json`; `app/app.py:47,279`; `docs/PENDIENTES_GRUPO.md:53` propone SIJ_9 como «estudio real».
- **Por qué importa:** la demo se ve unos 0,15 puntos mejor que el desempeño real. El artículo admite que el ensamble vio a los nueve; la app solo dice que son «del mismo conjunto».
- **Recomendación:** decirlo en voz alta y en la interfaz. Alternativas: usar para cada ejemplo solo el modelo que no lo vio, o mostrar el estudio FSFB (requiere resolver H1 y autorización).
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí

### 🟠 H13. No admite DICOM ni carpetas
- **Qué se observa:** solo un archivo; ni serie DICOM ni zip.
- **Evidencia:** `app/app.py:504-505`; `sij_infer.py:97`.
- **Por qué importa:** el hospital exporta DICOM. Exigir conversión contradice «se usa sin explicaciones».
- **Recomendación:** aceptar zip o varios `.dcm`, ordenar por posición, listar series y proponer la coronal STIR.
- **Esfuerzo:** medio · **¿Antes del 2 dic?:** no (mencionarlo)

### 🟠 H14. No avisa ante secuencias no válidas
- **Qué se observa:** T1 y T2 coronales dan «confianza media» 73–77 %, sin avisos, igual o mayor que STIR. Las series axiales marcan zonas pequeñas sin aviso de geometría. Los volúmenes del mismo paciente cambian según la secuencia (izquierda 15–29 cm³; derecha 23–33 cm³ entre T1, T2 y STIR).
- **Evidencia:** §6; `sij_infer.py:214` solo revisa dimensiones.
- **Por qué importa:** el usuario puede aceptar un resultado en una secuencia nunca usada para entrenar.
- **Recomendación:** pedir confirmación «coronal oblicua STIR»; con DICOM, leer secuencia y orientación.
- **Esfuerzo:** bajo-medio · **¿Antes del 2 dic?:** aviso en texto

### 🟡 H15. Detalles de despliegue
- `demo.launch` (`app/app.py:556`) no desactiva la telemetría de Gradio, y la fuente se carga desde Google (`:87`): revisar para uso hospitalario.
- El nombre del archivo aparece en pantalla y en las descargas; si lleva el nombre del paciente, se propaga.
- La imagen `python:3.12-slim` no instala fuentes: según el código (`sij_infer.py:320`), el resumen PNG saldría sin tildes. No probado.
- Docker expone en `0.0.0.0` sin autenticación.
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** no

### 4.6 App — interfaz para el especialista

### 🟢 F3. Lo que funciona bien
Tres pasos numerados, español clínico, «lectura rápida», aviso de que no diagnostica sacroileítis, «No es un dispositivo médico» arriba y abajo, cortes a revisar, mapa de confianza y errores comprensibles. Sin errores de consola en el recorrido.

### 🟠 H16. Jerga y supuestos que el médico no domina
- **Qué se observa:** la pantalla principal habla de «NIfTI», «.raw», «vóxeles». Los tres ejemplos muestran vóxeles, nunca cm³. DICOM no se menciona hasta que falla. El botón dice «máscara (NIfTI)».
- **Evidencia:** captura de escritorio con «Caso 1»; `app/app.py:505`.
- **Por qué importa:** afecta «usa su lenguaje» y «autocontenida».
- **Recomendación:** «Descargar región marcada»; escribir «¿Tiene DICOM? Todavía no se admite» junto a la carga; ejemplos con espaciado real o explicación breve.
- **Esfuerzo:** bajo · **¿Antes del 2 dic?:** sí si hay tiempo

### 🟠 H17. Lateralidad «de la imagen»
- **Qué se observa:** «izquierda» es la de la pantalla. En el estudio FSFB la izquierda de la imagen es la **derecha del paciente**.
- **Evidencia:** orientación DICOM de la serie 4; texto de ayuda en `app/app.py`.
- **Por qué importa:** «Tamaño · lado izquierdo» puede informarse en el lado equivocado. Se explica, pero la tarjeta invita al error.
- **Recomendación:** rotular «lado izquierdo de la pantalla»; cuando haya orientación, mostrar D/I del paciente.
- **Esfuerzo:** bajo (rótulo) / medio · **¿Antes del 2 dic?:** rótulo

### 🟡 H18. Pantallas pequeñas
En 390 px hay desplazamiento horizontal (452 px) y el título de la gráfica se corta. En 1366×768 los hallazgos quedan bajo el pliegue. Para la demo, reducir el zoom del navegador. **Esfuerzo:** bajo.

### 4.7 Presentación

### 🟠 H19. Falta tiempo ocupado y sobra texto
- **Qué se observa:** unos 7 de 12 minutos con las notas y la demo. Las diapositivas 4 y 5 tienen 150 y 137 palabras. La 2 y la 9 también son densas.
- **Evidencia:** `.pptx` y notas.
- **Por qué importa:** la rúbrica valora no leer y ajustarse al tiempo.
- **Recomendación:** añadir una diapositiva «¿Qué tan bueno es 0,64?» (atlas, articulación omitida, estudio FSFB) y recortar texto.
- **Esfuerzo:** medio · **¿Antes del 2 dic?:** sí

---

## 5. Fallas de razonamiento

| Afirmación | Por qué no se sostiene | Cómo decirlo |
|---|---|---|
| «MedSAM Dice 0,94» como prueba de buen asistente (diap. 4, resumen, conclusiones) | **Circular**: la referencia sale de MedSAM; en 5 pacientes el Dice tras postproceso es 1,0 por construcción. | «Conservamos sin cambios el 89 % de las máscaras. Eso mide cuánto corregimos, no exactitud.» |
| «MedSAM supera a SAM» como aporte (artículo §V) | El mismo sesgo. Añadir «lo favorece» no lo convierte en evidencia. En los 4 pacientes corregidos (0,87 vs 0,69) sigue habiendo sesgo. | «No podemos comparar su exactitud sin una referencia independiente.» |
| «Solo hubo que corregir a mano el 24 %» (notas diap. 4) | Hubo asistencia de IA; el porcentaje mezcla conjuntos. | «Se corrigieron 24 de 103 cortes, con apoyo de IA.» |
| «La anotación asistida reduce el esfuerzo» | No se midió tiempo ni línea base manual. | «Requirió 72 cajas y 29 operaciones; el ahorro no se midió.» |
| «La 2.5D es más estable» (diap. 6 y 9) | IC 95 % de la diferencia de DE: −0,001 a 0,062; Pitman-Morgan p = 0,077. | «Mostró menor dispersión, no concluyente.» |
| «El preentrenamiento fue determinante» | La red sin ImageNet queda bajo un atlas sin imagen: no convergió con ese presupuesto. | «Con 30 épocas y paciencia 8, sin ImageNet no logró entrenar.» |
| «Localiza bien; falla en los extremos» | Omite 11 articulación-corte y un atlas localiza casi igual. Los extremos sí concentran errores. | «Ubica la zona; el borde y la extensión son imprecisos.» |
| «El ruido de la referencia pone un techo» | No se midió variabilidad entre anotadores. | Presentarlo como hipótesis. |
| «No existen conjuntos públicos con segmentaciones» (resumen) | No se puede probar una inexistencia. | «No identificamos…» |
| «App lista para un usuario final» (diap. 9) | H8, H11, H13. | «Prototipo funcional; falta DICOM y validación.» |
| «Objetivo (iii)/negocio (b): Cumplido» | El conteo está; la reducción de esfuerzo no. | «Parcial». |
| «No se contó con la cohorte FSFB» | Hay un estudio FSFB en `test-data/`. Confirmar cuándo llegó y si puede usarse. | «Recibimos un estudio sin referencia; análisis solo exploratorio.» |

---

## 6. Prueba con `test-data/` (FSFB)

**Alcance:** un solo paciente, sin máscaras de referencia. **No hay métricas de exactitud.** Resonador GE de 1,5 T, 7 series, píxel de 0,2–0,39 mm, corte de 3 mm.

Conversión con SimpleITK (orientación compatible):

| Serie | Cortes marcados | Confianza | Tamaño izq. / der. de pantalla (cm³) |
|---|---|---|---|
| **4 · Coronal STIR** (dominio esperado) | 14/25 (9–22) | 73 % | 29,0 / 23,0 |
| 0 · Coronal T1 | 14/25 | 73 % | 15,1 / 27,2 |
| 1 · Coronal T1 FS | 10/25 | 61 % | 16,1 / 7,2 |
| 2 · Coronal T2 | 15/25 | 77 % | 22,2 / 33,1 |
| 3 · Axial T1 FS | 4/38 | 53 % | 0,0 / 0,9 |
| 5 · Sagital STIR | 0/35 | — | 0 / 0 |
| 6 · Axial STIR | 3/38 | 62 % | 3,1 / 1,8 |

**Observación visual de la serie 4 (no radiológica, 12 cortes muestreados):**
- Las marcas caen en la zona de las articulaciones y no aparecen en los cortes anteriores ni en el último. Es alentador para un equipo distinto.
- Tienen forma de óvalo suave, no siguen la línea articular y varias parecen cargadas hacia el ilion.
- En algunos cortes falta o casi desaparece un lado.

**Conclusión exploratoria:** el modelo parece ubicar la región en un estudio externo. No se puede afirmar que generalice. Pida a la FSFB que un radiólogo marque algunos cortes de la serie 4: permitiría la primera métrica externa.

---

## 7. Preguntas difíciles del jurado

1. **¿0,64 es bueno?** Es moderado. Un atlas sin imagen logra 0,56–0,61; superamos ese piso por poco. Es una prueba de concepto.
2. **¿Quién validó las máscaras?** Ningún radiólogo. Se corrigieron con apoyo de IA. *(Revisen antes y digan solo lo que hayan hecho.)*
3. **¿No es circular comparar MedSAM con su referencia?** Sí. Ese número mide cuánto corregimos.
4. **¿Los ejemplos de la demo son nuevos?** No: el ensamble vio esos pacientes. El desempeño honesto es 0,64.
5. **¿Por qué 2.5D si no mejora?** Hipótesis razonable ante cortes gruesos; los datos no muestran mejora (p = 0,50).
6. **¿Sobreajuste?** Entrenamiento 0,70–0,84 frente a prueba 0,62–0,67; además, una partición parece subajustada.
7. **¿Por qué falta un lado en la figura?** Ocurre en 11 de 198, en los extremos. Es una falla conocida.
8. **¿Qué significa «confianza 84 %»?** No es probabilidad de acierto; está sobreestimada.
9. **¿Puedo cargar DICOM del hospital?** Aún no; requiere conversión y hoy la orientación importa.
10. **¿Para qué sirve clínicamente?** Hoy, como borrador que un especialista corrige. No diagnostica.
11. **¿Por qué no nnU-Net?** Por CPU y alcance; es el siguiente paso y la comparación que falta.

---

## 8. Plan de acción

### Hoy (antes de la sustentación)
- [ ] Excluir `test-data/` y `*.dcm` en `.gitignore`; avisar sobre la falta de anonimización (H1).
- [ ] Revisar las 9 hojas QA y llenar `revision_mascaras.csv`, o decir que no se revisaron (H2).
- [ ] Diapositivas: mencionar IA; corregir 0,94, 24 %, «más estable», «lista» (§5).
- [ ] Añadir diapositiva con atlas, tabla de entrenamiento/prueba y la omisión de un lado (H5–H7).
- [ ] Corregir orientación NIfTI con prueba, o quitar la recomendación de `dcm2niix` (H11).
- [ ] Texto en la app: confianza relativa, ejemplos vistos en entrenamiento, solo coronal STIR (H8, H12, H14).
- [ ] Ensayar a 12 min con la app abierta y zoom ajustado.

> `build_slides.py` sobrescribe lo editado a mano. Hacer los cambios de texto en el script.

### Antes del artículo (4 dic)
- [ ] Incluir línea base de atlas, error de volumen, HD95 y detección por articulación.
- [ ] Reescribir las afirmaciones de §5 y la tabla de cumplimiento.
- [ ] Alinear README, declaración de IA y hechos (H2).
- [ ] Decidir cómo reportar el estudio FSFB, con autorización.
- [ ] Revisar si conviene citar [arXiv 2405.07369](https://www.arxiv.org/pdf/2405.07369) (apareció en una búsqueda sobre delimitación de ASI; no lo leí).

### Trabajo futuro
- [ ] Referencia revisada por radiólogo y acuerdo entre observadores.
- [ ] Lectura DICOM con orientación y espaciado.
- [ ] nnU-Net, más épocas, validación más robusta y calibración.
- [ ] Cohorte FSFB anonimizada con máscaras.

---

## 9. Lo que no se pudo verificar

- **Reentrenamiento**, MedSAM/SAM y la comparación cajas/clic: usé las máscaras, predicciones y pesos guardados.
- **HD95 por articulación de la 2D**: sus predicciones no están versionadas.
- **Docker**, el notebook, `test_app_ui.py` y la instalación con las versiones fijadas de `requirements.txt` (usé versiones disponibles al instalar, en macOS y Python 3.11).
- **Apariencia** del `.pptx` y formato o límite de páginas del `.docx`: solo revisé el texto.
- **Referencias bibliográficas** y las cifras citadas de otros estudios.
- **Juicio anatómico**: mis observaciones de imágenes no sustituyen a un radiólogo.
- **Transparencia sobre `test-data/`:** no subí los archivos a ningún servicio ni imprimí datos del paciente. Sí inspeccioné texto técnico de las cabeceras (descripción del estudio, equipo y estación) y **miré mosaicos de las imágenes con el asistente de IA**, lo que envía esos píxeles a su proveedor. Las copias derivadas del estudio se borraron al terminar. Confirmen que esto es compatible con el acuerdo con la FSFB.
