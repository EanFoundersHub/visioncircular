# Carga directa de documentos · Visión Circular

## Contrato del Worker

`POST /api/documentos` recibe PDF, DOCX, XLSX o XLS de hasta 8 MiB. El navegador
envía `requestId` (UUID), `fileName`, `contentBase64`, `cargadoPor` y el contexto
de la tarjeta. El Worker no exige sesión firmada ni toma `cargadoPor` como
identidad: ese campo sirve únicamente para trazabilidad, siguiendo el patrón de
Swisscontact. El navegador nunca puede indicar una ruta de OneDrive.

El flujo debe comprobar que `empresaId` y `tipoAcompanamiento` correspondan a
registros reales del aplicativo. Si `bitacoraId` está presente, debe verificar
que esa bitácora pertenece a la empresa y modalidad recibidas. Para Línea Base,
planes e hitos, `bitacoraId` debe ser `null`; nunca se debe inventar una sesión.
La carga no requiere iniciar sesión ni validar quién escribió el nombre del
cargador. La validación de origen de navegador es CORS, no autenticación.

## Respuesta e idempotencia

El Worker envía `requestId` como `Idempotency-Key` al flujo y exige que éste
confirme el archivo definitivo, el registro asociado y el nombre de trazabilidad.
Devuelve `201` para
una creación y `200` para una repetición ya completada. La respuesta incluye
`verified`, `associated`, `requestId`, `fileId`, `filePath` y el contexto de la
tarjeta recibido:
`empresaId`, `bitacoraId`, `tipoArchivo`, `tipoAcompanamiento`, `nombreHito` y
`cargadoPor`.
Una respuesta del flujo con otro contexto, sin ruta o sin ID confirmado se trata
como fallo (`502`) y puede reintentarse con el mismo `requestId`.

El flujo debe implementar idempotencia de forma duradera: buscar primero el
`requestId`; si ya hay archivo y falta la fila de `VC Archivos`, completar esa
asociación; si todo existe, devolver el resultado guardado con `200`. Un fallo
de asociación no debe crear un segundo archivo en el reintento. El detector
`VC - Detectar Carga` debe ignorar cargas temporales y no registrar otra vez los
archivos cuya asociación haga el flujo directo.

## Organización de OneDrive y asociación

Raíz existente comprobada: `Mis archivos/VC_CARGAS` (actualmente vacía). El
Worker nunca recibe rutas. El flujo debe resolver iniciativa, modalidad, tarjeta,
nombre visible y ruta a partir de los registros del aplicativo, sin confiar en
una ruta enviada por el navegador. El nombre de quien carga es un dato declarativo
para trazabilidad, no una autenticación.

```text
VC_CARGAS/
  <Nombre oficial de la iniciativa>/
    Mentoría/
      Línea Base/
      Plan de Trabajo Individual/
      Hitos/Hito 01 - Mercado validado y propuesta de valor fortalecida/
      Bitácoras/AAAA-MM-DD - Sesión N - <BitacoraID>/Archivos de apoyo/
    Asesoría comercial/
      Plan de Trabajo/
      Hitos/Hito NN - <nombre autorizado>/
      Bitácoras/AAAA-MM-DD - Sesión N - <BitacoraID>/Archivos de apoyo/
    Asesoría financiera/
      Plan de Trabajo/
      Hitos/Hito NN - <nombre autorizado>/
      Bitácoras/AAAA-MM-DD - Sesión N - <BitacoraID>/Archivos de apoyo/
```

Resolver el primer nivel con el nombre oficial asociado a `empresaId`. Por ejemplo, los archivos de Plasti-Road van a `VC_CARGAS/Plasti-Road/`. Si dos iniciativas tienen el mismo nombre normalizado, añadir su ID a la carpeta para evitar cruces.

La interfaz de mentores modela Línea Base, Plan de Trabajo Individual y cuatro
hitos fijos de Mentoría; hitos 5 en adelante se nombran en el aplicativo. Las
asesorías comercial y financiera modelan su propio Plan de Trabajo e hitos
personalizados. El modal de bitácoras permite asociar archivos de apoyo a una
bitácora existente. Una etiqueta ordinal de sesión nunca sustituye el ID.

La fila de `VC Archivos` debe guardar los campos que lee el aplicativo, como
`empresaId`, `BitacoraID` (nulo en entregables empresariales), `TipoArchivo`,
`TipoAcompanamiento`, `NombreArchivo`, `IdentificadorArchivo`, `RutaArchivo`,
`FechaCarga`, `CargadoPor`, `Estado = Asociado`, el enlace de apertura y
`requestId` para la deduplicación. Conservar el archivo previo al reemplazar y
hacer vigente el nuevo sólo después de confirmar el archivo y la asociación.

## Estado de integración

La lista real `VC Archivos` en `Fase Founders Hub` ya tiene las columnas de texto
`requestId` (con valores únicos), `TipoAcompanamiento` y `NombreHito`. La unicidad
de `requestId` ofrece el punto de control para la idempotencia; el flujo aún debe
consultar y escribir esos campos, junto con los existentes, antes de crear otro
archivo al reintentar.

El Worker valida el formato y la estructura del contexto, envía la clave de
idempotencia y comprueba la confirmación del flujo. La pertenencia real de la
bitácora y la escritura idempotente se deben comprobar en el flujo. Un contexto
coherente no identifica al cargador ni demuestra que pueda escribir en esa sesión. El flujo «VC - Carga directa de
archivos de apoyo - Pruebas» todavía tiene acciones que apuntan a rutas de
Swisscontact y usa un esquema que no coincide con este Worker. Debe migrarse a
OneDrive `VC_CARGAS`, validar el contexto con las fuentes autorizadas del
aplicativo, registrar `CargadoPor` y escribir en `VC Archivos` del sitio `Fase
Founders Hub` antes de activar la prueba integral.

La carga es abierta para quien tenga el enlace: CORS limita el navegador oficial,
pero no autentica ni restringe a los visitantes. El flujo debe validar que los
IDs y la modalidad existan y correspondan antes de guardar.

El acceso público a grabaciones grandes conserva su ruta actual. Esta carga
directa no admite grabaciones ni implementa carga por bloques.

## Enlace de lectura en la tarjeta

Para una carga autorizada a compartirse por enlace, el flujo crea un vínculo de
solo lectura para el identificador definitivo devuelto por OneDrive. Guarda el
vínculo en el registro asociado y devuelve ese mismo valor como `webUrl`. La
consulta del portal puede exponerlo como `SharingUrl` o `WebUrl`; `RutaArchivo`
sigue guardando la ruta interna de OneDrive. El vínculo debe corresponder a un
solo archivo y su ámbito debe ser el que se haya autorizado para ese documento.

La tarjeta usa `webUrl` al terminar la carga. Tras actualizar la pantalla,
prefiere `SharingUrl` si está disponible. Para los vínculos compartidos de
OneDrive institucional, muestra **Abrir** y **Descargar**. El segundo control
añade `download=1` y conserva los demás parámetros. Los enlaces antiguos
conservan la acción **Abrir**.

El enlace del PDF sintético de la bitácora 40 se creó mediante una ejecución
manual separada. La creación y persistencia automática del vínculo en el flujo
de carga todavía requieren configuración y una prueba real.
