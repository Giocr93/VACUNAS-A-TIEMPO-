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
| Historial por etapas y evaluación integral | Código BETA preservado | Verificar historial anterior y reconciliación de identidad en nube sin modificar ni duplicar dosis; prueba de interfaz |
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
