# Integración en Profesional BETA, aislada
- Gestión de accesos junto a Unidades (o barra superior) visible para la identidad administrativa DEMO. La pantalla muestra permisos ficticios en memoria, sin conexión ni autoridad real. Regresar a la BETA mediante enlace.
- Captura rápida, antes de guardar: comprobación local ya existente seguida de una coincidencia externa ficticia (EJEMPLO PRUEBA DEMO EXTERNO, 01/01/2020). Bloquea alta cuando coincide y no muestra datos de terceros. No se agrega al censo; no es una búsqueda global de Supabase.
- No modificar el canal de producción. El build conserva la CSP sin conexión externa y el cliente de nube bloqueado. La integración real exige backend separado, sustitución de todas las rutas globales y confirmación de identidad en servidor. 
