# VAT Profesional — congelación y candidata 2.3.4.39
Fecha de revisión: 2026-12-23.
- Base de la rama de publicación: release/v2.3.4.24-egress-seguro, d3c5b797c18b48a758fdbd67093ce3f370270e9d.
- Código BETA congelado: 44cfde9f1fe9a8c2c3381be1d5d1af5e325838e0 (árbol beta completo, 61 archivos).
- La base distribuible se reconstruye del snapshot 2.3.4.37 con 202 hashes fijados; incorpora la candidata nativa de captura rápida previamente preparada para 2.3.4.38, corrige coherencia de versión/PWA/entradas, limita búsqueda rápida a expedientes con unidad confirmada y conserva el acceso habitual al expediente si falla el salto a vacunación.
- 2.3.4.39 es candidata, NO publicada ni aprobada. La configuración de Netlify impide publicar esta rama de consolidación. No fusionar antes de aprobar las puertas de salida.

## Matriz de integración (ninguna función nueva)
| Bloque | Estado | Puerta previa a publicación |
|---|---|---|
| Captura rápida nativa, derechohabiencia por número, estado de nacimiento, rayito y guardado | Incluido en primera candidata | Prueba de navegador aislada aprobada (run 51362517995); sincronización en entorno autorizado pendiente |
| CURP provisional y colonias editables/alias por unidad | Integrado en candidata nativa; pruebas de navegador ampliadas | Borrador en campo existente provisionalCurp, nunca curp ni _syncId; catálogo local administrador por unidad y dispositivo; confirmar sincronización y edición en entorno autorizado |
| Motor clínico, red de frío, recomendaciones y priorización, Hepatitis B/hexavalente | Controles técnicos nativos integrados; reglas BETA preservadas para revisión | Revisión de fuente clínica aplicable y producto por esquema, regresión con inventario, bloquear caducidad y verificar consumo real |
| Historial por etapas y evaluación integral | Integración documental en candidata; pruebas Node aprobadas | Verificar historial anterior y reconciliación de identidad en nube sin modificar ni duplicar dosis; prueba de interfaz |
| RDA 1A/1B/1C, 06-P, Anexo H y G | Código BETA preservado | Conciliar Excel/impresión con macro autorizada, especialmente temperatura Anexo H/G, firmas y categorías no inequívocas |
| Censo INEGI, manzana, vivienda, familias, pirámide, metas POA | Código BETA preservado | Validar archivos oficiales, asociación de AGEB/manzana/sector, sincronización y aislamiento por unidad; no usar metas ficticias |
| Accesos y conexión familiar | Código BETA preservado | Ensayos de identidad, autorización, consentimiento, revocación y aislamiento por unidad; no habilitar mecanismos de DEMO |
| Escuelas | Aplazado | No incorporar |

## Resultados locales
- Compilación BETA exacta del commit congelado con base local fijada: correcta.
- 19 suites Node sin navegador: correctas (incluye cliente del puente).
- Build de primera candidata: 202 archivos verificados; sintaxis de los dos módulos JS modificados y control de allowlist/hash/identidad de versión correctos.
- El ejecutable de Chromium local no está instalado correctamente; no hay confirmación E2E ni de sincronización real. La automatización CI de esta rama intenta completar las pruebas visuales aisladas. No se tocaron registros ni tablas de Supabase.

## Procedimiento
1. No ejecutar beta/build_beta.py para producción; solo en directorio separado de QA. Dist debe contener exclusivamente archivos autorizados por verify_release.py.
2. Validar esta primera candidata en entorno aislado, posteriormente integrar los bloques preservados de uno en uno con un adaptador al registro nativo. No usar los fixtures BETA, los accesos de demostración ni desactivar autenticación, nube, permisos o controles clínicos.
3. Tomar respaldo autorizado, comprobar versión/deploy activo, conservar despliegue anterior para rollback, completar revisión funcional y clínica; comprobar que las migraciones necesarias no destruyen datos.
4. Solo tras aprobación explícita de los bloques y publicación, fusionar hacia la rama de release y verificar Netlify, URL y versión. No publicar desde main (base histórica).

### Segundo bloque: CURP y colonias
- El generador porta la aproximación de 16 caracteres de BETA, con terminación ??, no una CURP oficial. La opción de completar requiere documento y no guarda un valor incompleto. Se invalida el borrador al cambiar datos de identidad.
- Catálogo editable en atención rápida para administradores: carga explícita de las 13 colonias de Venustiano Carranza, alias aprobados, nombres libres, sin aprendizaje automático de domicilios ni copia entre unidades; la configuración es local por dispositivo y unidad. No asigna AGEB automáticamente.
- Pruebas Node del núcleo de producción: correctas. Build y verificación de 202 hashes: correctos. La primera candidata pasó en GitHub Actions con navegador aislado; la prueba ampliada se ejecuta en el nuevo commit. Los mocks no certifican sincronización Supabase real.
- La prueba de navegador detectó la generación automática antigua de 18 caracteres. Se añadió un guard específico al módulo 57 para desactivarla solo en captura rápida, conservando CURP oficial vacío hasta captura de documento. Nueva regresión pendiente.

### Tercer bloque: seguridad clínica técnica e inventario
- Se incorporan parches acotados a los módulos nativos 38, 39 y 72. No se reemplaza el motor entero por BETA ni se modifican reglas de dosis/esquemas.
- Se verifica existencia finita, lote activo y caducidad válida; frasco abierto con vigencia explícita, hora válida y menor límite; se bloquea en el instante de vencimiento. La aplicación actual utiliza la fecha de hoy; los registros anteriores usan antecedentes y no consumen inventario.
- Se elimina la envoltura antigua de Hepatitis B que podía consumir de nuevo y se conserva la asistencia de fila. El núcleo vuelve a validar los objetos vigentes tras confirmar, comprueba cantidades acumuladas, confirma la persistencia local del registro/stock/frasco/auditoría y revierte la mutación ante escritura local fallida comprobada. Si el resultado de persistencia es incierto, se pide verificar el expediente antes de repetir.
- Prueba Node del código distribuible aprobada: lote inactivo/caducado/fecha inválida, cantidades inválidas, ruta, frasco expirado/futuro/sin límite, elección entre dos frascos, descuento único, duplicado, reversión en fallo y error posterior a escritura. Build y hashes aprobados. Regresión de navegador y sincronización autorizada aún pendientes.
- Pendientes: revisión clínica por presentación, edad, esquemas, sugerencias y fin de sesión; apertura/desecho en interfaz y conciliación de stock entre dispositivos. No se certifica seguridad clínica ni concurrencia en nube por estas pruebas locales.

### Cuarto bloque: historial y evaluación integral
- La regresión anterior (run 51448554474) terminó correctamente, incluidas pruebas de navegador aisladas. No certifica sincronización real ni revisión clínica institucional.
- Se portan los dos motores documentales de BETA y el panel histórico, sin sustituir la cartilla nativa ni alimentar el motor actual con una lista truncada de vacunas. Los paneles están plegados inicialmente; la navegación dentro del historial no remonta la cartilla vigente.
- Se conserva el registro único de aplicaciones. Etapas por fecha de nacimiento y aplicación, sin crear ni borrar dosis al cumplir 10, 20 o 60 años. Comparación por identidad persistente, sin coincidencias por nombre ni respuestas de portal sin identidad.
- Guardado de dictamen separado en clinicalProfile.historicalReviews con fuente, profesional, unidad, fecha y huella de evidencia. Requiere sesión, permiso y expediente local confirmado de la unidad; los expedientes de consulta global permanecen de lectura en este nuevo panel. Si cambian dosis, fecha de nacimiento, producto u otros datos de evidencia se invalida la revisión anterior. El guardado se verifica en almacenamiento local y los registros de vacunación permanecen intactos.
- La captura histórica utiliza la navegación nativa, limita la fila a la fecha real de la etapa autorizada y no descuenta inventario. El registro con caducidad previa a la fecha queda para revisión, no cuenta como evidencia válida.
- El porcentaje, cuando el modelo tiene denominador, es documental del núcleo evaluado, no cobertura de toda la cartilla. Los rezagos quedan como elementos de revisión; se difiere mostrar recomendaciones históricas específicas hasta validar las fuentes/criterios con el profesional. PVU 2026, p. 34: validar antecedentes en registro institucional y continuar esquemas según criterios aplicables.
- Pruebas Node del distribuible y verificación de hashes aprobadas; se añadió prueba de navegador al workflow. Chromium local carece del ejecutable real. Pendiente validar UI en CI y persistencia/sincronización de dictámenes y captura de etapa en entorno autorizado, sin pacientes reales ni modificaciones Supabase.

### Quinto bloque: formatos oficiales — revisión de la candidata
- Regresión 51454989703: Node y build aprobados; navegador falló al seleccionar la etapa adolescente. Se ajustó la prueba a la edad real relativa al día de ejecución y selector de etapa; se conserva la apertura de paneles al remontar el mismo expediente.
- RDA 1A/1B/1C/06-P: se porta modelo compartido de conciliación y generación de XLSX de BETA sobre la plantilla existente, con paginación, códigos de derechohabiencia, corrección de columnas de domicilio, distinción de aplicaciones actuales y antecedentes, y exclusión de referencias globales. El RDA del profesional requiere unidad activa y coincidencia por identificador o correo registrado; nombre solo no basta. Los registros legacy sin atribución segura se advierten y no se cuentan. Registro actual adquiere unidad activa verificada.
- Anexo H: coordenadas según PNG real 1495 × 1874; G según PNG real 2375 × 3080. Las temperaturas decimales se conservan, se excluyen otras unidades, se señalan lecturas H no graficadas y no se contabiliza mantenimiento como normal. No se inventan frascos ni lotes. Se han ajustado máscaras de datos de ejemplo y encabezados, pero falta revisar plantilla visual completa, segundo turno, clasificación y firmas.
- La descarga RDA genera el libro de revisión con hoja de conciliación. Se ocultan accesos antiguos a exportadores diarios alternativos para evitar confusión y se distingue la plantilla fuente sin llenar. Las descargas H/G llenas, cotejo de celdas con el Excel original, impresión y firma institucional siguen pendientes. No se modificó la base de datos.
- Build y hashes aprobados; pruebas locales de módulos clínicos e historial, aislamiento de formatos, geometría SVG y generación XLSX desde el archivo de producción aprobadas. La prueba XLSX usa 27 pacientes ficticios; ocho hojas resultantes y conciliación con las aplicaciones. Falta regresión de navegador CI y cotejo real en Excel. No publicar todavía.

### Corrección de regresión de historial (25 de diciembre)
- La ejecución 51501932581 aprobó build, pruebas clínicas, formatos y XLSX; se detuvo en la selección de etapa adolescente en Chromium. No se considera aprobada la candidata.
- Se independizan las clases de los desplegables de los nombres de los paneles antiguos; se mantiene la etapa y apertura por sesión/unidad/paciente durante un redibujado nativo, se reinicia al salir o cambiar de expediente, y se actualiza solo el panel vigente al guardar el dictamen.
- La prueba de navegador verifica identidad concreta, presencia de la etapa antes de abrir, interacción real, conservación tras un nuevo render, regreso a niñez y guardado de revisión. Registra diagnóstico previo y posterior, solo con datos sintéticos.
- Pruebas Node de historial, seguridad clínica, formatos y verificador de hashes correctas. Pendiente resultado de la nueva regresión Chromium; producción y Supabase sin cambios.
- Diagnóstico Chromium 51761205844: al abrir expediente 333 se verificaron ambas etapas; 1.5 s después el expediente había sido reemplazado por el paciente recién dado de alta. Causa localizada en módulo 85: reenvolvía el guardado nativo al iniciar y programaba una navegación redundante (140/420 ms). Ahora el núcleo 100 es el único propietario de la navegación posterior al alta cuando está instalado; se conserva el comportamiento legacy si no existe ese núcleo. Se versiona el módulo 85 y se evita el retorno tardío del flujo rápido si el usuario ya salió de él. Prueba exige que permanezca exactamente el expediente 333, sin recurrir a una espera artificial previa a la transición.
