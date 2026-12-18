# Atención rápida BETA

Acceso principal desde Pacientes, al lado de Registrar nuevo paciente; abre una pantalla independiente con búsqueda o alta mínima, sin mostrar el padrón debajo. Al elegir o guardar un paciente abre la captura de vacunas con ese expediente precargado mediante la ruta clínica existente (incluye las validaciones de red de frío). Al terminar devuelve a Pacientes para atender al siguiente. No se agrega un segundo formulario en Vacunación; solo aparece la confirmación de seguridad al entrar desde Atención rápida. Búsqueda por nombre o CURP, coincidencias por identidad y nacimiento, alta mínima con derechohabiencia (códigos de las leyendas de la plantilla incluida), dirección, edad calculada y expediente local sin sectorización. No genera CURP ficticia ni presupone antecedentes. La revisión de cartilla y aplicaciones reales se confirma junto a guardar. La puerta clínica existente sigue siendo la única autoridad de guardado de aplicaciones.

El selector agrupa frascos vigentes y otros lotes. Se propone automáticamente un único frasco compatible o el último lote de uso del vacunador del día si identifica un único frasco vigente. Si hay varios candidatos se conserva la selección física obligatoria. El siguiente paciente se busca después de terminar el guardado.

## RDA

Se reparó la pérdida silenciosa de pacientes por límite de la primera hoja. La vista preliminar genera todas las hojas de Anexo 1A, 1B y 1C y muestra observaciones de conciliación con 06-P; excluye antecedentes y registros con incidencia clínica pendiente. Se corrigieron columnas de dirección y se incorporó la derechohabiencia en las vistas impresas.

Pendiente: validar cada celda del 06-P contra la macro, Anexo H, encabezados y firmas; la exportación XLSX de prueba se describe abajo. No se habilita el Excel simplificado descartado en versiones anteriores. La impresión existente es una vista preliminar, no un formato ya certificado. Ningún cambio en producción, nube o Supabase.

Pruebas: python beta/test_build_local.py (local, con ZIP fijado y hashes); node beta/test-winter.cjs; node beta/test-rapid.cjs. Prueba de 25 pacientes de un grupo: 3 hojas, exclusión de antecedente y de otro vacunador, identificación de dosis no mapeada.

## Excel RDA (BETA)
El botón de descarga exporta desde la plantilla XLSX original, con 1-A, 1-B, 1-C, 06-P (ambas caras) y Conciliación BETA. Solo aplicaciones de la fecha y del vacunador conectado; antecedentes excluidos. Paginación 10/10/12, papel oficio/legal horizontal y ajuste a página. No se aproxima una categoría desconocida a otra vacuna ni se inventan códigos censales. Las observaciones requieren revisión antes de imprimir. La hoja de conciliación contiene datos clínicos y debe manejarse localmente como información confidencial. Pendiente: contraste con macro oficial, revisión visual en Excel/impresora y exportación Anexo H. La plantilla contiene categorías que requieren metadatos adicionales (p. ej. VPH y grupo de riesgo); no se certifica todavía la entrega institucional.



## Derechohabiencia y CURP provisional
El desplegable de alta rápida muestra 1–9 conforme a la macro y acepta la tecla numérica cuando tiene foco. El botón junto a CURP construye una aproximación editable con nombre, apellidos, sexo, nacimiento y entidad opcional (XX si se desconoce); termina en ?? porque no asigna homoclave ni dígito oficial. Se conserva como curpProvisional, separado del campo curp para evitar que el RDA o la detección por CURP traten un borrador como identidad confirmada. En búsqueda de expediente aparece Completar CURP y permite corregir el valor con el documento, sin crear un paciente adicional. El RDA avisa en conciliación si falta el CURP oficial. Revisar todo el valor contra el documento, incluidos casos con nombres y apellidos especiales. El modo BETA usa sólo datos ficticios.


## Colonia editable (BETA)
La captura rápida ofrece un combo editable, búsqueda por nombre, prefijos, iniciales y algunas variantes de la lista de la unidad. La flecha muestra el catálogo completo; teclado y ratón permiten seleccionar, y los nombres no listados se guardan como texto libre. Se normalizan sólo coincidencias exactas sin diferencias de acento/capitalización, no se reclasifican domicilios ni se asigna AGEB. La lista de nueve colonias indicada por Gio se limita al identificador de la unidad ficticia BETA; el catálogo puede leerse de `data.rapidNeighborhoodCatalogByUnit[unitId]` si se configura explícitamente. No se mezclan listas entre unidades ni se aprenden automáticamente textos de pacientes. Pendiente: administración del catálogo por unidad, tratamiento de variantes con revisión humana y eventual integración de calles/censo nominal.


## Corrección de guardado y colonias — 18 dic 2026
El botón de alta ejecuta explícitamente la operación, también admite envío por teclado, muestra estado y errores, evita doble pulsación y espera el guardado antes de abrir vacunación. Ante fallo elimina únicamente el nuevo registro no confirmado, no el último elemento arbitrario; si almacenamiento confirma el registro no lo duplica. La captura de vacunas abre el aviso de seguridad ante datos o verificaciones faltantes en vez de dejar una indicación que puede pasar inadvertida. No se desactivó ningún control. Se añaden José López Portillo, Ocho de Marzo, Nueve de Marzo y Unidad Habitacional Militar al catálogo DEMO (13 colonias).

## Hepatitis B — inventario y revisión del motor
Para entradas nuevas se ofrece Hepatitis B 20 µg/mL multidosis; el código HEPB_PED queda sólo para consultar/editar lotes anteriores. El lote pediátrico ficticio original se desactiva sin cambiar cantidades ni antecedentes. No se convierten lotes anteriores ni se modifica producción. La regla de dosificación por edad del motor existente requiere revisión jurisdiccional: PVU 2026 pp. 37 y 44 distingue dosis neonatal de 10 µg desde frasco 20 µg/mL y, desde 11 años, esquemas de 2 dosis de 20 µg o 3 dosis de 10 µg. No se valida el corte de 18 años por defecto sin confirmar producto, esquema y circular aplicable. Fuente: https://www.gob.mx/cms/uploads/attachment/file/1076033/LINEAMIENTOS_GENERALES_2026_rem.pdf .

## Futuro: escuelas por unidad
Catálogo independiente de escuelas en Censo Nominal (CCT, nombre, nivel/modalidad, colonia, domicilio, coordenadas y responsable), configurable por unidad; mapa y conteo de planteles por nivel. Calendario de visitas/campañas, matrícula agregada por ciclo y grupo, metas/cobertura verificadas y sin duplicar expedientes nominales. No inferir matrícula de INEGI ni cargar datos de menores sin necesidad. Pendiente definir fuente oficial y permisos; no implementado en este bloque.
