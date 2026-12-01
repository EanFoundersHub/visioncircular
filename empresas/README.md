# Portal de empresas · Visión Circular

Este módulo contiene una **vista de solo lectura** para cada empresa participante. A diferencia del ADMIN o la interfaz de mentores, no incorpora controles de escritura, creación de bitácoras, carga de archivos ni elección de empresa.

## Pantallas

- `empresas/index.html`: progreso por modalidad, bitácoras y archivos asociados; la empresa se determina a partir de un enlace **firmado**, no de un `empresaId` modificable.
- `empresas/biblioteca.html`: copia adaptada de la biblioteca de `admin/documentos.html`, con su mismo catálogo `documentos/catalogo.json` y reproductor, sin navegación al ADMIN.
- `admin/empresas.html`: página de distribución para pegar en memoria los enlaces generados en el gateway y copiarlos por empresa. **Nunca almacena las claves en GitHub ni en localStorage.**
- `cloudflare/empresa-portal-worker.js`: gateway autenticado de lectura para SharePoint/Power Automate y emisión privada de los cinco enlaces.

## IMPORTANTE: estado de activación

Los HTML y el Worker están versionados en GitHub, pero **los enlaces no deben compartirse hasta que se haya desplegado y configurado el gateway**. `empresas/config.js` contiene intencionalmente la URL vacía para evitar una falsa sensación de seguridad.

El endpoint actual de Power Automate que usa el ADMIN es una URL firmada de invocación; por sí sola, **no comprueba quién puede consultar cada empresa**. Esa URL y su firma nunca deben incluirse en el nuevo portal de empresas ni usarse directamente desde el navegador de las empresas.

**Bloqueador de privacidad de la infraestructura existente:** el HTML actual del ADMIN ya incorpora esa URL firmada en código del repositorio. Por tanto, aunque este nuevo portal valide enlaces firmados, **no es posible afirmar que los datos de las empresas estén aislados de forma integral** mientras la URL antigua siga disponible y acepte peticiones con un `empresaId` libre. Antes de compartir enlaces externos hay que **revocar o proteger esa invocación**, reubicar la credencial en el backend y actualizar las pantallas existentes (ADMIN y mentores) para acceder mediante una ruta autenticada. Esta migración no está realizada en este cambio y requiere coordinación con Power Automate/SharePoint.

## Activación segura

1. Publicar las páginas HTML en el mismo sitio actual donde se sirven los archivos del repositorio (por ejemplo, GitHub Pages o el hosting existente). Verificar la URL real `https://<dominio>/.../empresas/`.
2. Desplegar el Worker en Cloudflare Workers. Ejemplo:
   ```bash
   npx wrangler deploy cloudflare/empresa-portal-worker.js --name vision-circular-empresas
   ```
3. Configurar **secretos** en Cloudflare, sin escribirlos en archivos públicos:
   - `CONSULTAR_EMPRESA_URL`: URL completa del flujo existente usado por el ADMIN para consultar una empresa.
   - `LINK_SIGNING_SECRET`: secreto aleatorio largo (al menos 32 bytes) para firmar los enlaces.
   - `ADMIN_LINK_KEY`: contraseña larga e independiente para emitir enlaces (distinta del secreto de firma).
   - `ALLOWED_ORIGIN`: origen HTTPS exacto de la web pública, p. ej. `https://example.com` sin ruta.
   - `PORTAL_URL`: URL pública completa de la carpeta de empresas, terminada en `/empresas/`.

   Configurarlos con `npx wrangler secret put NOMBRE --name vision-circular-empresas` o desde Cloudflare Dashboard > Workers > Settings > Variables and Secrets.

4. En `empresas/config.js`, establecer `window.VC_EMPRESAS_API = 'https://<worker-desplegado>';`. Solo se publica aquí el origen público de la API, **jamás las claves**.
5. Desde un terminal administrado, emitir enlaces con la clave `ADMIN_LINK_KEY` (no desde un navegador público):
   ```bash
   curl -X POST 'https://<worker-desplegado>/admin/emitir' -H 'X-Admin-Key: <ADMIN_LINK_KEY>'
   ```
   La respuesta es un JSON con cinco enlaces `{empresa,slug,url}`, firmados individualmente. Cada enlace vence en 365 días.
6. Abrir `admin/empresas.html`, pegar el JSON generado y copiar **uno por uno** los enlaces correspondientes a:
   - Plastiroad
   - Reusalo Tech 4.0
   - Homeko
   - Sórter
   - Sweven

   Cada enlace tiene forma `https://<sitio>/empresas/#acceso=<firma>`. **Los cinco tokens son distintos**. El token se guarda en el fragmento (`#`) para que no viaje automáticamente en solicitudes de navegación al servidor web. El JavaScript lo envía solo al gateway autenticado por el encabezado `Authorization: Bearer`.

## Comportamiento y limitaciones

- El Worker valida la firma y el vencimiento y fija internamente el `empresaId`. Cambiar parámetros o editar la URL no permite consultar otras empresas.
- Únicamente se permiten rutas `GET /api/empresa` para consultar y `POST /admin/emitir` para emitir enlaces con clave. Las consultas del portal no generan ni modifican registros.
- El Worker utiliza el flujo de consulta existente; devuelve solo `bitacoras` y `archivos` de la empresa, **no** el prediagnóstico.
- Los enlaces directos a archivos de OneDrive/SharePoint pueden requerir permisos Microsoft. El portal **no cambia** esos permisos, ni convierte documentos privados en públicos.
- La biblioteca utiliza el mismo catálogo y reproductor del ADMIN, pero su vista requiere un enlace firmado válido y no contiene navegación al panel administrativo. Los archivos estáticos del catálogo y las rutas multimedia mantienen su política de acceso original; si deben ser privados, eso requiere una protección de origen separada.
- Se usan enlaces de acceso tipo *capability link*: cualquier persona que reciba un enlace válido puede usarlo hasta su vencimiento. Compartirlos únicamente con la empresa destinataria. Rotar `LINK_SIGNING_SECRET` invalida todos los enlaces anteriores; se pueden emitir otros.
- El código fuente público no sustituye una prueba de seguridad: verificar origen permitido, CORS, que no haya acceso sin token, vencimiento, aislamiento por empresa, políticas de SharePoint y disponibilidad del Worker.
- Si se requiere acceso individual mediante cuentas Microsoft en lugar de enlaces firmados, debe incorporarse autenticación Entra ID y asignación de permisos por usuario en el gateway.

## Pruebas de aceptación

1. Abrir el portal sin token: denegado, sin datos.
2. Abrir con token caducado o alterado: denegado, sin datos.
3. Abrir enlace de Plastiroad: solo datos de Plastiroad.
4. Sustituir o agregar `empresaId=2` en el enlace de Plastiroad: el servidor ignora el parámetro y mantiene la empresa firmada.
5. Comprobar los otros cuatro enlaces con la misma lógica.
6. Confirmar que no aparecen controles de carga, creación o edición de bitácoras.
7. Abrir documentos vinculados y comprobar permisos de OneDrive.
8. Abrir Biblioteca y regresar al portal sin ir a ADMIN, conservando la firma.

**No hay todavía una puesta en producción comprobada de este gateway ni enlaces emitidos por él.**
