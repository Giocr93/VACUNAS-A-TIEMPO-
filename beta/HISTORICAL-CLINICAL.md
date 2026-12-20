# Auditoría histórica clínica BETA (no certificación ni orden de aplicación)

Primera cobertura automatizada: núcleo infantil 0–9 de cohortes 2012–2026 al concluir la etapa. Para cohortes de nacimiento anteriores a 2012 o etapas distintas, conservar consulta, evaluación documental por etapa y dictamen profesional; no extrapolar porcentajes. Para cohortes futuras, revalidar vigencia de los lineamientos antes de uso real. La referencia de 2012–2018 usa esquema histórico nacional y admite variantes documentadas de producto; no se pretende reconstruir cada campaña/estado/año.

Requisitos documentales: BCG, pentavalente acelular/hexavalente (primarias + refuerzo), HB (monovalente y componentes documentados), RV1/RV5, neumococo conjugada, SRP y DPT. El denominador cuenta requisitos, no número de inyecciones: una hexavalente puede acreditar más de un componente. No equivale a cobertura de la cartilla completa: no incluye influenza, COVID, OPV de campaña, hepatitis A según su introducción, riesgos, situaciones neonatales especiales o esquemas privados. No mostrar porcentaje si producto RV, composición pentavalente o esquema mixto/neonatal sin resolución impiden fijar el denominador. No inventar dosis, no modificar registro histórico ni marcar un antecedente por fecha de nacimiento. Criterios conservadores de fecha, número de dosis e intervalo; situaciones alternativas requieren revisión profesional.

Valoración de rezagos con PVU 2026: rotavirus fuera de ventana, alternativas Td/Tdpa, SR e HB por edad y antecedentes, neumococo por riesgo; no son órdenes de capturar/aplicar. Los elementos de revisión no se pueden convertir automáticamente en vacunas seleccionadas. Recuperación posterior documentada de SR, HB o Td no reescribe el porcentaje infantil. El dictamen profesional de la etapa permanece independiente.

La vista de historial y evaluación integral son paneles independientes, plegados por defecto; no reemplazan la cartilla vigente. Revisión longitudinal de todas las etapas alcanzadas, con cortes por cumpleaños y evidencia de continuidad para SR, Td y HB. No genera dosis ni altera el motor vigente en cohortes no evaluables. La valoración por edad y riesgo es informativa.

Referencias oficiales:
- PVU 2015, pp. 4, 23–26: https://www.censia.salud.gob.mx/contenidos/descargas/vacunas/Lineamientos_PVUySNS2015.PDF
- ROP PROSPERA 2018, intervenciones pentavalente acelular: https://diariooficial.gob.mx/nota_detalle_popup.php?codigo=5509738
- PVU 2019, pp. 25, 27–33, 35: https://www.gob.mx/cms/uploads/attachment/file/416064/Lineamientos_Generales_PVU_y_SNS_2019.pdf
- PVU 2026, pp. 35–44, 49, 64: https://www.gob.mx/cms/uploads/attachment/file/1076033/LINEAMIENTOS_GENERALES_2026_rem.pdf

Prueba local: python beta/test_build_local.py; node beta/test-historical-clinical.cjs; node beta/test-history.cjs; node beta/test-lifetime-clinical.cjs; node beta/test-winter.cjs; node beta/test-hepb.cjs. BETA aislada, datos ficticios, sin migración ni prueba Supabase/producción. Requiere validación clínica institucional y navegador antes de despliegue real.
