# Evidencia de pruebas — Backend PISYS (Fase 1)

Generado automáticamente con `npm run coverage` el 2026-12-01 · Node v22.23.4 · sin dependencias externas (node:test).

## Resumen
```
ℹ tests 86
ℹ suites 18
ℹ pass 86
ℹ fail 0
```

## Casos ejecutados (por requisito)
```
▶ jwt y contraseñas (unidad)
  ✔ firma y verifica; rechaza expirado, alterado y alg distinto
  ✔ hash scrypt verifica y rechaza
  ✔ limitador cuenta ventana
✔ jwt y contraseñas (unidad)
▶ autenticación y permisos (HTTP)
  ✔ login correcto devuelve token y usuario; perfil funciona
  ✔ credenciales malas: 401 con mensaje genérico; datos inválidos: 422
  ✔ tras 5 fallos el login se bloquea con 429
  ✔ rutas protegidas: sin token 401, token inválido 401, rol incorrecto 403, admin accede a todo
  ✔ logout revoca el token
  ✔ token expirado devuelve 401
  ✔ admin crea usuarios: valida contraseña, rol y correo repetido
  ✔ usuario desactivado ya no autentica
✔ autenticación y permisos (HTTP)
▶ solicitudes y candidatos
  ✔ CRUD de solicitudes y cambio de estado válido/ inválido
  ✔ validaciones: fecha pasada y responsable inexistente
  ✔ el evaluador solo ve sus solicitudes; no puede crear
  ✔ elimina solicitud sin ofertas pero no una con postulaciones
  ✔ candidatos: alta separada, ficha, edición, duplicado, filtro y borrado
✔ solicitudes y candidatos
▶ postulaciones, entrevistas y evaluaciones (flujo integrado)
  ✔ vincular candidato a oferta: duplicado, oferta no vigente, inexistentes
  ✔ listado con filtros por estado, oferta, candidato y texto
  ✔ agenda: valida fecha pasada, hora fuera de rango, choque de horario y entrevistador inexistente
  ✔ calendario: filtra por rango; el evaluador ve solo sus entrevistas; reprograma y cancela
  ✔ evaluación: solo el evaluador asignado, después de la entrevista, con regla de comentarios
  ✔ estado de la postulación: transiciones válidas, cupos, historial y notificación
  ✔ notificaciones: listar, solo no leídas y marcar como leída
  ✔ dashboard: contadores, serie semanal y alertas por rol
✔ postulaciones, entrevistas y evaluaciones (flujo integrado)
▶ validación de salidas de IA (unidad)
  ✔ acepta el banco propio y construye plantilla sin exponer la clave
  ✔ limpia HTML y caracteres de control
  ✔ rechaza formatos inválidos
  ✔ puntúa en el servidor (IPIP invertidos, ICAR, SJT)
  ✔ mock genera resumen, preguntas y adecuación coherentes con los requisitos
  ✔ fábrica de motor: mock por defecto, gemini exige clave
✔ validación de salidas de IA (unidad)
▶ adaptador Gemini (fetch simulado)
  ✔ envía clave en cabecera, instrucciones de sistema y datos delimitados; interpreta el JSON
  ✔ mapea errores: 429, 500, red caída y respuesta no JSON → 503
  ✔ construye las cuatro solicitudes (pruebas, resumen, preguntas, adecuación)
✔ adaptador Gemini (fetch simulado)
▶ pruebas psicolaborales y informes de IA (HTTP)
  ✔ genera plantilla con IA: queda en borrador y la clave de respuestas no sale del servidor
  ✔ una plantilla en borrador no se puede asignar; hay que aprobarla (revisión humana)
  ✔ asigna: valida postulación, oferta correcta y duplicados; el token se muestra una sola vez
  ✔ el candidato abre su prueba por token (sin login) y no ve la clave
  ✔ valida respuestas: incompletas, preguntas desconocidas, opciones inválidas y rangos
  ✔ responder calcula el puntaje en el servidor, notifica y bloquea un segundo envío
  ✔ enlaces expirados o desactivados responden 410; solo se desactivan los pendientes
  ✔ alerta de enlace por expirar en el panel
  ✔ elimina plantillas solo si no fueron asignadas
  ✔ informes de IA: estado, criterios y limitaciones visibles; pendiente de revisión humana
  ✔ revisión humana: exige justificación, es única y queda registrada
  ✔ privacidad: al proveedor solo llegan datos anónimos (sin nombre, correo ni teléfono)
  ✔ si la IA falla o responde mal, la API responde 503 y no guarda nada
  ✔ ranking orientativo por oferta, restringido por rol
✔ pruebas psicolaborales y informes de IA (HTTP)
▶ configuración
  ✔ valores por defecto y validaciones de producción
✔ configuración
▶ esquemas de validación
  ✔ acepta datos válidos y descarta campos desconocidos
  ✔ reporta cada campo inválido
  ✔ coerción desde texto (query/multipart)
  ✔ genera JSON Schema
✔ esquemas de validación
▶ utilidades
  ✔ paginar, reloj en zona del negocio y sumarDias
✔ utilidades
▶ stores
  ✔ MemoryStore cumple el contrato (numérico y texto) y revierte transacciones
  ✔ MongoStore cumple el mismo contrato con un driver simulado
  ✔ crearBaseMongo y crearPoolOracle usan el driver cargado dinámicamente
  ✔ OracleStore genera SQL parametrizado, convierte tipos y maneja transacciones
✔ stores
▶ almacenamiento de carpetas
  ✔ slug, carpeta nombre-id único, guardar sin sobrescribir y bloqueo de rutas fuera
✔ almacenamiento de carpetas
▶ lectura de peticiones
  ✔ parsearJson: vacío, válido, inválido y no-objeto
  ✔ parsearMultipart: campos, archivo y formularios mal formados
  ✔ errores: cualquier excepción desconocida se convierte en 500 genérico
✔ lectura de peticiones
▶ servidor: límites y errores HTTP
  ✔ rechaza JSON demasiado grande (413), multipart sin cabecera y error interno (500) sin filtrar detalles
✔ servidor: límites y errores HTTP
▶ arranque, datos de demostración y scripts
  ✔ sembrarCatalogos y sembrarDemo son idempotentes
  ✔ iniciar() levanta el servidor con datos demo y cerrar() lo detiene
  ✔ crearStores elige Oracle y Mongo cuando se configuran y cierra sus conexiones
  ✔ la API completa funciona con MongoStore (simulado) como base de documentos
  ✔ script crear-usuario: valida uso y crea el usuario
✔ arranque, datos de demostración y scripts
▶ ofertas: crear, editar, publicar, despublicar, eliminar
  ✔ crea una oferta en borrador con todos los campos y la consulta
  ✔ valida: cupos, categoría, sueldo, fecha pasada, evaluador inexistente
  ✔ publicar → aparece en el portal; despublicar → desaparece
  ✔ edita y elimina; no elimina con postulaciones
  ✔ listado interno con filtros por estado
  ✔ no publica sin requisitos ni con solicitud vencida o finalizada
  ✔ ofertas crea la solicitud: el evaluador creador se asigna; sin responsable falla
✔ ofertas: crear, editar, publicar, despublicar, eliminar
▶ portal público: búsqueda, filtros y detalle
  ✔ lista solo ofertas vigentes con conteo por categoría
  ✔ filtra por categoría, modalidad, ubicación y texto (sin tildes)
  ✔ detalle no expone datos internos; una oferta vencida desaparece
  ✔ rutas: 404 desconocida, 405 método incorrecto, preflight CORS, cabeceras de seguridad
  ✔ OpenAPI y Swagger UI están disponibles y documentan los errores
✔ portal público: búsqueda, filtros y detalle
▶ postulación pública con CV
  ✔ postula, crea carpeta "nombre-id", guarda CV y queda en estado Postulado
  ✔ rechaza duplicado, sin CV, sin términos, tipo, tamaño y firma falsa
  ✔ no permite postular a oferta no publicada o inexistente
  ✔ mismo correo reutiliza candidato y carpeta al postular a otra oferta
  ✔ el evaluador solo descarga CV de postulaciones que tiene asignadas
  ✔ registra la descarga en la bitácora
  ✔ un archivo borrado del disco devuelve 404 controlado
✔ postulación pública con CV
```

## Cobertura de líneas por archivo (umbral exigido: 85 %)
```
ℹ start of coverage report
ℹ --------------------------------------------------------------------
ℹ file                | line % | branch % | funcs % | uncovered lines
ℹ --------------------------------------------------------------------
ℹ src                 |        |          |         | 
ℹ  ai                 |        |          |         | 
ℹ   banco.js          | 100.00 |   100.00 |  100.00 | 
ℹ   gemini.js         | 100.00 |   100.00 |  100.00 | 
ℹ   index.js          | 100.00 |   100.00 |  100.00 | 
ℹ   mock.js           | 100.00 |    95.24 |  100.00 | 
ℹ   validar.js        | 100.00 |    97.22 |  100.00 | 
ℹ  app.js             | 100.00 |    98.89 |   98.70 | 
ℹ  auth               |        |          |         | 
ℹ   jwt.js            | 100.00 |    93.75 |   66.67 | 
ℹ   password.js       | 100.00 |    90.91 |  100.00 | 
ℹ  config.js          | 100.00 |   100.00 |  100.00 | 
ℹ  domain             |        |          |         | 
ℹ   auth.js           | 100.00 |    91.30 |  100.00 | 
ℹ   candidatos.js     |  97.37 |    85.71 |  100.00 | 61-63
ℹ   constantes.js     | 100.00 |   100.00 |  100.00 | 
ℹ   dashboard.js      |  95.51 |    90.48 |   94.74 | 54-55 57-58
ℹ   documentos.js     |  98.18 |    77.36 |   92.86 | 51-52
ℹ   entrevistas.js    | 100.00 |    88.39 |   93.94 | 
ℹ   informes.js       | 100.00 |    91.49 |   83.33 | 
ℹ   notificaciones.js |  94.59 |    81.82 |  100.00 | 16-17
ℹ   ofertas.js        | 100.00 |    92.00 |  100.00 | 
ℹ   postulaciones.js  |  98.16 |    94.39 |   94.74 | 101-104
ℹ   pruebas.js        |  98.36 |    96.47 |  100.00 | 162-164
ℹ   solicitudes.js    |  97.83 |    79.69 |  100.00 | 131-133
ℹ   util.js           | 100.00 |    86.96 |  100.00 | 
ℹ  http               |        |          |         | 
ℹ   body.js           | 100.00 |    91.07 |  100.00 | 
ℹ   errors.js         | 100.00 |   100.00 |  100.00 | 
ℹ   limite.js         | 100.00 |   100.00 |  100.00 | 
ℹ   router.js         | 100.00 |    96.43 |   90.00 | 
ℹ  index.js           |  94.23 |    86.67 |   75.00 | 50-52
ℹ  openapi.js         | 100.00 |    95.56 |  100.00 | 
ℹ  repos              |        |          |         | 
ℹ   esquema.js        | 100.00 |   100.00 |  100.00 | 
ℹ   memory.js         | 100.00 |    94.34 |  100.00 | 
ℹ   mongo.js          | 100.00 |   100.00 |   94.12 | 
ℹ   oracle.js         | 100.00 |    92.63 |  100.00 | 
ℹ  seed.js            | 100.00 |   100.00 |  100.00 | 
ℹ  storage            |        |          |         | 
ℹ   carpetas.js       | 100.00 |   100.00 |  100.00 | 
ℹ  validation         |        |          |         | 
ℹ   schema.js         |  99.17 |    94.87 |  100.00 | 91
ℹ --------------------------------------------------------------------
ℹ all files           |  99.22 |    92.67 |   97.00 | 
ℹ --------------------------------------------------------------------
ℹ end of coverage report
```
