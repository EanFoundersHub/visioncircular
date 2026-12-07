# Carga directa de archivos de apoyo

El Worker recibe documentos PDF, DOCX, XLSX y XLS de hasta 8 MiB. Configurar el origen del portal en `VC_UPLOAD_ORIGIN` y guardar `VC_DOCUMENT_UPLOAD_FLOW_URL` y `VC_UPLOAD_TOKEN_SECRET` como secretos del Worker. Usar credenciales propias de Visión Circular.

## Identidad y autorización

El portal requiere un emisor de sesiones autorizado. Después de autenticar al mentor y comprobar su asignación a la bitácora, el emisor firma `base64url(JSON).base64url(HMAC-SHA256)`. La firma cubre el primer segmento codificado. El JSON contiene `scope: "vc:documento:cargar"`, `sub`, `exp` en segundos Unix, `empresaId`, `bitacoraId` y `tipoArchivo: "Archivo de apoyo"`. Mantener la clave de firma en el servidor. El permiso debe tener vigencia corta y entregarse a la sesión ya autenticada.

## Contrato del flujo

El portal envía un POST a `/api/documentos` con el permiso Bearer y JSON con `requestId`, `fileName` y `contentBase64`. El Worker agrega la identidad, la empresa y la bitácora del permiso firmado.

Power Automate debe validar la relación empresa–bitácora, resolver la carpeta del programa con los datos institucionales, guardar el documento definitivo con la conexión de Microsoft y actualizar `VC Archivos`. Usar `requestId` para recuperar el mismo resultado al reintentar, también cuando el archivo se haya creado y falte el registro. El flujo devuelve `verified: true`, `associated: true`, `bitacoraId` numérico y `fileId` de texto solo después de confirmar ambos pasos. Puede devolver 201 para la primera carga y 200 para un reintento ya completado.

## Estado

Este cambio contiene el Worker. El flujo, la emisión del permiso y la conexión del botón del portal se deben integrar y probar con una bitácora de prueba antes de publicarlo. La carga de grabaciones grandes se gestiona por separado.
