# Atención rápida BETA

Modo opcional en Vacunación. Búsqueda por nombre o CURP, coincidencias por identidad y nacimiento, alta mínima con derechohabiencia (códigos de las leyendas de la plantilla incluida), dirección, edad calculada y expediente local sin sectorización. No genera CURP ficticia ni presupone antecedentes. La revisión de cartilla y aplicaciones reales se confirma junto a guardar. La puerta clínica existente sigue siendo la única autoridad de guardado de aplicaciones.

El selector agrupa frascos vigentes y otros lotes. Se propone automáticamente un único frasco compatible o el último lote de uso del vacunador del día si identifica un único frasco vigente. Si hay varios candidatos se conserva la selección física obligatoria. El siguiente paciente se busca después de terminar el guardado.

## RDA

Se reparó la pérdida silenciosa de pacientes por límite de la primera hoja. La vista preliminar genera todas las hojas de Anexo 1A, 1B y 1C y muestra observaciones de conciliación con 06-P; excluye antecedentes y registros con incidencia clínica pendiente. Se corrigieron columnas de dirección y se incorporó la derechohabiencia en las vistas impresas.

Pendiente: validar cada celda del 06-P (el mapeo previo incluye aproximación a columnas blancas, y no basta para certificar clasificación), Anexo H, encabezados y firmas, y exportación XLSX oficial con plantillas originales de la unidad. No se habilita el Excel simplificado descartado en versiones anteriores. La impresión existente es una vista preliminar, no un formato ya certificado. Ningún cambio en producción, nube o Supabase.

Pruebas: python beta/test_build_local.py (local, con ZIP fijado y hashes); node beta/test-winter.cjs; node beta/test-rapid.cjs. Prueba de 25 pacientes de un grupo: 3 hojas, exclusión de antecedente y de otro vacunador, identificación de dosis no mapeada.
