# Vacunas a Tiempo · Familias

Aplicación familiar independiente de Vacunas a Tiempo Profesional.

## Incluye
- Cuenta familiar con correo y contraseña.
- Recuperación de contraseña.
- Varios integrantes en una sola cuenta.
- Recuperación de expedientes existentes mediante QR, folio VAT, CURP o teléfono + código familiar.
- Conservación de registros profesionales sin recaptura.
- Resumen, Cartilla, Citas, Historial, Carátula y Mis datos.
- Cartillas visuales por etapa de vida.
- Registro familiar de vacunas con evidencia.
- Revisión profesional de antecedentes.
- Recordatorios.
- Cámara QR.
- PWA y funcionamiento offline básico.
- Fotografía opcional del paciente para la carátula.
- Impresión / PDF.
- Aviso de privacidad y consentimiento.

## Backend
Comparte el mismo proyecto Supabase de Vacunas a Tiempo, pero la interfaz familiar es un sitio independiente.

## Netlify
La carpeta es autónoma: no depende de `../shared` ni de archivos del sitio profesional.
Consulta `DEPLOY_NETLIFY.md` antes de publicar.

## Seguridad
Las funciones de recuperación del expediente, bundle familiar y edición familiar requieren sesión autenticada y validan que el integrante pertenezca a la cuenta familiar actual.
