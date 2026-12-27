# VAT Profesional: identidad y futura vinculación con Familias

La captura rápida de esta rama trata las coincidencias como candidatos; no fusiona ni vincula pacientes automáticamente. Cuando el CURP oficial coincide pero nombre/fecha difieren, o coinciden nombre/fecha y difiere el CURP oficial/sexo, se bloquea el guardado rápido y se pide revisión. El CURP provisional no se utiliza como identidad única. La búsqueda normal y el registro completo no fueron modificados; siguen requiriendo auditoría de identidad y pruebas.

Prueba: `node beta/test-bridge-identity.cjs` (nueve casos sintéticos). La revisión clínica, fechas y RDA no se cambiaron.

El backend de la futura vinculación se conserva en `Giocr93/VACUNAS-A-TIEMPO-FAMILIAS`, rama `release/plus-v208-review`, archivos `review/bridge-staging.sql` y `review/bridge-verification.md`. No se ha aplicado ni activado; debe validarse separado del Supabase compartido. No ejecutar con datos reales. El UUID existente debe preservarse durante la vinculación institucional, no crear un expediente al emparejar una cartilla.

Pendiente: cola institucional, interfaces, conciliación de vínculos existentes, desactivar rutas de folio/token legadas tras pruebas, evaluar cachés/revocación y autorización legal/institucional.
