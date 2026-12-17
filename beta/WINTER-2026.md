# BETA: campaña invernal 2026–2027

Fuente: Lineamientos Generales 2026–2027 de CENSIA, Capítulo COVID-19, página 23 (desecho al término de jornada) y Anexo 1, enmienda de 8/oct/2026, cuadro 4 (página 40). https://www.gob.mx/salud%7Ccensia/documentos/lineamientos-de-la-campana-de-vacunacion-para-la-temporada-invernal-2026-2027

Las reglas se limitan a Comirnaty XFG tapa gris oscuro y Spikevax LP.8.1. No se asigna una regla de marca a presentaciones antiguas/desconocidas. Los lotes genéricos no se ofrecen para aplicación actual; se requiere alta verificada. La unidad de inventario para Moderna es un equivalente de 0.5 mL, de modo que una dosis de 0.25 mL consume 0.5 unidades; esto no certifica un máximo de extracciones pediátricas. La existencia y desecho se miden por volumen; la extracción efectiva y técnica aséptica deben verificarse físicamente. Para Pfizer, el fin de jornada es registrado al abrir, se propone en aperturas siguientes y nunca extiende el límite de punción o caducidad. Para Pfizer, al terminar antes de la hora prevista, registrar el desecho por fin de sesión.

Pruebas: `python3 beta/build_beta.py` y `node beta/test-winter.cjs` (en desarrollo se usó el ZIP exacto de la publicación y se verificaron los seis hashes del build). Datos de prueba: DEMO-PFIZER-XFG y DEMO-MODERNA-LP81. Verificar interfaz y publicación antes de considerar una promoción. No se modifican autenticación, producción ni Supabase.

## Elegibilidad de COVID-19 en BETA

CENSIA, apartados 2.8 y 4, páginas 23–25 y 31. Del 12 de octubre de 2026 al 2 de abril de 2027, inclusive. El registro actual de estas presentaciones fuera de la campaña se detiene para revisión. Se conserva la captura de antecedentes.

De 6 a 59 meses se prioriza completar dos dosis separadas por 28 días sin reiniciar. No se indica un refuerzo anual automático en menores sanos. De 5 a 59 años se documenta la indicación en cada aplicación. Desde los 60 años basta el criterio de edad para el grupo objetivo. El sistema comprueba tres meses calendario para dosis estacionales posteriores y evita repetir en la temporada. Para menores de cinco con esquema completo y comorbilidad se usa por precaución el intervalo de tres meses y se requiere revisión clínica antes de producción. Confirmar el brazo de menor uso para Pfizer.

Se probó el motor generado y la transferencia con datos ficticios y controles simulados. Quedan pendientes la revisión de expedientes ambiguos, la validación clínica institucional y una prueba completa de interfaz en dispositivos reales antes de producción.


## Moderna LP.8.1 entre jornadas

Criterio operativo local comunicado por el responsable de la BETA el 17 de diciembre de 2026. El cuadro 4 describe la conservación, mientras que la página 23 menciona el fin de jornada. La continuidad entre jornadas se basa en la aclaración local comunicada, sin extenderla a Pfizer.

Se cuentan 24 horas corridas desde la primera punción, con caducidad y límites anteriores más restrictivos. La hora de fin de sesión previa no acorta ese plazo. Un frasco descartado o agotado permanece fuera de uso. Para cada aplicación el operador confirma conservación continua de +2 a +25 °C y protección de la luz solar directa. Esta verificación manual queda en clinicalSafety junto al identificador del frasco. No hay lectura automática de temperatura. Si falta evidencia de conservación, no utilizar y seguir el procedimiento de red de frío.
