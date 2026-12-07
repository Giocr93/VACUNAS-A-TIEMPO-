# Publicar VAT Familias como sitio independiente en Netlify

## Qué se publica
Publica **únicamente el contenido de la carpeta `vat-familias/`**.
No publiques ni reemplaces el sitio profesional de Vacunas a Tiempo.

## Opción A · ZIP directo (la más sencilla)
1. En Netlify crea un sitio nuevo, separado de `vacunasatiempo.netlify.app`.
2. Usa el archivo **VAT_Familias_Netlify_Directo.zip** del paquete final.
3. Ese ZIP ya tiene `index.html`, `_redirects`, `_headers` y todos los recursos en la raíz; está preparado para despliegue manual directo.
4. No uses el ZIP del repositorio completo ni reemplaces el sitio profesional.

## Opción B · Conectar GitHub
Repositorio: `Giocr93/VACUNAS-A-TIEMPO-`
Rama: `feature/vat-familias-mvp`
Base directory: `vat-familias`
Publish directory: `.`
Build command: vacío

## Después del primer despliegue
Netlify te dará una URL parecida a:
`https://nombre-del-sitio.netlify.app/`

Antes de probar confirmación de correo o recuperar contraseña, entra a:
Supabase Dashboard → Authentication → URL Configuration

Configura:
- **Site URL:** la URL exacta del nuevo sitio de VAT Familias.
- **Additional Redirect URLs:** la URL exacta del sitio y, si usarás previews, un patrón de preview de Netlify.

Ejemplo:
`https://vat-familias.netlify.app/**`

Para previews:
`https://**--vat-familias.netlify.app/**`

En producción conviene mantener la URL exacta del sitio como principal.

## Prueba final antes de compartir con familias
1. Crear una cuenta familiar con correo.
2. Confirmar correo.
3. Cerrar sesión e iniciar sesión.
4. Probar “Recuperar contraseña”.
5. Desde una cuenta vacía, elegir “Ya tiene cartilla en Vacunas a Tiempo”.
6. Escanear un QR/usar folio de un paciente conocido.
7. Confirmar que aparezcan automáticamente nombre, datos, vacunas, citas, cartilla y carátula.
8. Revisar que la cartilla correspondiente a la edad muestre fechas y lotes en las casillas correctas.
9. Abrir Historial, Citas, Carátula y Mis datos.
10. Registrar una vacuna desde casa y confirmar que quede como pendiente.
11. Probar cámara/QR en iPhone y Android.
12. Instalar como PWA y probar apertura sin conexión.

## Arquitectura final
- Vacunas a Tiempo Profesional: sitio independiente actual.
- VAT Familias: sitio Netlify independiente.
- Ambos usan el mismo proyecto Supabase.
- VAT Familias no depende de archivos del sitio profesional para cargar.
