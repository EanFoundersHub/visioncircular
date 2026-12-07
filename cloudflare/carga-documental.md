# Carga directa de documentos · Visión Circular

## Contrato del Worker

`POST /api/documentos` recibe PDF, DOCX, XLSX o XLS de hasta 8 MiB. El navegador
envía `requestId` (UUID), `fileName` y `contentBase64`; no puede indicar una ruta
de OneDrive. El Worker valida una autorización firmada de corta duración y
agrega al pedido su `sub`, `empresaId`, `tipoAcompanamiento`, `tipoArchivo`,
`bitacoraId` y, para hitos personalizados, `nombreHito`.

La firma HMAC-SHA-256 cubre `base64url(JSON)`. Claims obligatorios:

- `scope: "vc:documento:cargar"`
- `sub`: identidad estable emitida por el mecanismo institucional de autenticación
- `exp`: entero Unix, posterior al momento actual y no más de 15 minutos en el futuro
- `empresaId`: entero positivo autorizado por el emisor
- `tipoAcompanamiento`: `Mentoría`, `Asesoría comercial` o `Asesoría financiera`
- `tipoArchivo`: la tarjeta autorizada del aplicativo
- `bitacoraId`: positivo para `Archivo de apoyo`; `null` para planes, Línea Base e hitos
- `nombreHito`: nombre exacto para hitos personalizados; `null` en otros entregables

El emisor debe autenticar al mentor y verificar su asignación a la empresa y, para
archivos de sesión, la pertenencia del `BitacoraID` a esa empresa. Ni el selector
de empresa ni un correo ingresado en el formulario son prueba de identidad.

## Respuesta e idempotencia

El Worker envía el mismo `requestId` como `Idempotency-Key` al flujo y exige que
éste confirme el archivo definitivo y el registro asociado. Devuelve `201` para
una creación y `200` para una repetición ya completada. La respuesta incluye
`verified`, `associated`, `requestId`, `fileId`, `filePath` y el contexto firmado:
`empresaId`, `bitacoraId`, `tipoArchivo`, `tipoAcompanamiento` y `nombreHito`.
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
nombre visible y ruta a partir de registros autorizados y claims firmados.

```text
VC_CARGAS/
  Construye Visión Circular/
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

La interfaz de mentores modela Línea Base, Plan de Trabajo Individual y cuatro
hitos fijos de Mentoría; hitos 5 en adelante se nombran en el aplicativo. Las
asesorías comercial y financiera modelan su propio Plan de Trabajo e hitos
personalizados. El modal de bitácoras permite asociar archivos de apoyo a una
bitácora existente. Una etiqueta ordinal de sesión nunca sustituye el ID.

La fila de `VC Archivos` debe guardar los campos que lee el aplicativo, como
`empresaId`, `BitacoraID` (nulo en entregables empresariales), `TipoArchivo`,
`TipoAcompanamiento`, `NombreArchivo`, `IdentificadorArchivo`, `RutaArchivo`,
`FechaCarga`, `Estado = Asociado`, el enlace de apertura y `requestId` para la
deduplicación. Conservar el archivo previo al reemplazar y hacer vigente el nuevo
sólo después de confirmar el archivo y la asociación.

## Estado y bloqueo de activación

El portal actual no autentica mentores y el repositorio no contiene un emisor de
permisos con identidad institucional. El Worker implementa la validación del
contrato, pero no emite tokens. No desplegarlo ni activar el flujo hasta integrar
un emisor autorizado y probar la autorización cruzada. Los campos de nombre y
correo que ya existen en el formulario no pueden reemplazar ese requisito.

El flujo «VC - Carga directa de archivos de apoyo - Pruebas» todavía tiene
acciones de almacenamiento que apuntan a rutas de Swisscontact y usa un esquema
que no coincide con este Worker. Debe migrarse a OneDrive `VC_CARGAS`, validar el
contexto con las fuentes autorizadas del aplicativo y escribir en `VC Archivos`
del sitio `Fase Founders Hub` antes de habilitarlo.

El acceso público a grabaciones grandes conserva su ruta actual. Esta carga
directa no admite grabaciones ni implementa carga por bloques.

