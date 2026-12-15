# PISYS · Backend (EVA3 – Fase 1)

API REST monolítica en **Node.js 22 sin framework** para el portal de empleo y la gestión de reclutamiento de una empresa comercializadora de salmón.
Base principal **Oracle** (esquema de EVA2 + migración), **MongoDB** para perfiles, pruebas psicolaborales, informes de IA, notificaciones y bitácora, e **IA de apoyo con Google Gemini** (o un generador local simulado).

> Esta es la **Fase 1 (backend)**. El frontend React (Fase 2) consumirá esta API.

## Arquitectura

```
src/
  http/        router, lectura de cuerpo JSON/multipart, errores con formato único, limitador
  auth/        JWT HS256 y hash scrypt (módulo crypto de Node)
  validation/  esquemas que validan Y generan el OpenAPI
  domain/      reglas de negocio (ofertas, solicitudes, candidatos, postulaciones, entrevistas, pruebas, informes IA, dashboard)
  repos/       memory | oracle | mongo  (misma interfaz: insert/get/find/count/update/remove/transaction)
  ai/          gemini (REST), mock, banco de ítems, validación estricta y puntaje en servidor
  storage/     carpetas privadas por candidato
  app.js       ensamblado y tabla de rutas (fuente única para el router y para Swagger)
```

Las reglas de los triggers de EVA2 (publicar exige requisitos, postular solo a ofertas vigentes, sin postulaciones duplicadas, fecha de entrevista ≥ hoy, nota < 40 exige comentarios, etc.) están replicadas en la capa de servicio, así la API responde con códigos HTTP claros y los triggers quedan como segunda barrera en Oracle.

## Puesta en marcha

Requisitos: Node ≥ 22.5. **No hay dependencias obligatorias.**

```bash
cp .env.example .env            # edite los valores (JWT_SECRET ≥ 32 caracteres en producción)
SEED_DEMO=true npm start        # modo memoria + IA simulada + datos ficticios
```

- Swagger UI: `http://localhost:3000/api/docs` · especificación: `/api/openapi.json`
- Usuarios de demostración (contraseña = `SEED_PASSWORD`, por defecto `Pisys#2026`): `admin@pisys.test`, `analista@pisys.test`, `evaluador@pisys.test`. Todo el contenido es ficticio.

### Con Oracle y MongoDB reales
```bash
npm install                                  # instala oracledb (modo Thin, sin Instant Client) y mongodb
# 1) Oracle: ejecute pisys_oracle_completo.sql (EVA2) y luego sql/07_migracion_eva3.sql
# 2) MongoDB: mongosh "mongodb://localhost:27017" mongo/pisys_mongo_v2.js
# 3) .env: DB_MODE=oracle  DOCS_MODE=mongo  ORACLE_USER/PASSWORD/CONNECT_STRING  MONGO_URI
USUARIO_PASSWORD='Clave#1234' npm run fijar-password -- analista@pisys.test   # empleados de EVA2 sin contraseña
USUARIO_PASSWORD='Clave#1234' npm run crear-usuario -- "Nombre" "Apellido" correo@dominio ANALISTA
```

## Roles y permisos (se aplican en el backend, no solo en pantalla)

| Rol | Puede |
|---|---|
| `ADMIN` | Todo, incluida la creación de usuarios |
| `ANALISTA` (analista de reclutamiento) | Ofertas, solicitudes, candidatos, postulaciones, agenda, pruebas e informes de IA |
| `EVALUADOR` (profesional evaluador) | Ver solo sus solicitudes/postulaciones asignadas, descargar sus CV, registrar y editar sus evaluaciones |

Sin token → `401`; con token pero sin rol → `403`; recurso ajeno → `403`; no existe → `404`.

## Códigos de error (formato único `{ "error": { "codigo", "mensaje", "detalles?" } }`)

`400` solicitud mal formada · `401` no autenticado · `403` sin permiso · `404` no existe · `405` método no permitido · `409` conflicto con reglas de negocio (duplicado, transición inválida, sin cupos…) · `410` enlace de prueba expirado/desactivado · `413` archivo demasiado grande · `415` tipo no soportado · `422` validación (con detalle por campo) · `429` demasiados intentos · `500` error interno (sin detalles) · `503` servicio de IA no disponible.

## Seguridad implementada

- JWT HS256 con expiración; el cierre de sesión **revoca** el token (lista `revocados`). Contraseñas con scrypt. Bloqueo tras 5 logins fallidos (429) y mensaje de error idéntico para correo/clave incorrectos.
- CV: solo PDF/DOC/DOCX, tamaño máximo `MAX_CV_BYTES`, verificación de firma del archivo (no solo extensión), nombre de archivo saneado, carpeta `<nombre>-<id único>` por candidato bajo `STORAGE_DIR`, **nunca servida como estático**: se descarga solo por `/api/documentos/:id/descargar` con control de acceso y registro en bitácora.
- Enlaces de pruebas: token aleatorio de 256 bits; en la base solo se guarda su hash SHA‑256; expiran y pueden desactivarse.
- Cabeceras de seguridad, CORS limitado a `CORS_ORIGIN`, límite de tamaño de cuerpo, protección contra path traversal.

## IA de apoyo (Gemini)

- La IA **propone**, una persona **decide**: las plantillas nacen en `borrador` y deben aprobarse antes de asignarse; los informes nacen `pendiente` y requieren revisión humana con justificación (≥ 10 caracteres). Ninguna ruta aprueba, rechaza ni contrata automáticamente.
- Criterios y limitaciones se devuelven en cada informe (`criterios`, `limitaciones`, `advertencia`) y en `GET /api/ia/estado`.
- **Datos hacia el proveedor**: solo requisitos del cargo y perfil anónimo (sin nombre, correo ni teléfono; se enmascaran correos y teléfonos del texto libre). Los CV no se leen ni se envían. Use siempre datos ficticios en la demostración.
- La respuesta del modelo se valida estrictamente (formato, rangos, limpieza de HTML) antes de guardarse; el **puntaje de las pruebas lo calcula el servidor**, y la clave de respuestas nunca sale por la API. Entradas delimitadas contra inyección de instrucciones.
- IPIP‑NEO no se usa para ordenar candidatos (no existe una "mejor" personalidad); el ranking orientativo promedia evaluaciones, ICAR y SJT disponibles.
- `AI_PROVIDER=mock` (por defecto sin clave) no envía nada a terceros. El modelo se configura con `GEMINI_MODEL`; **verifique en Google AI Studio el modelo y los límites vigentes de su plan**. En el plan gratuito Google puede usar los datos enviados para mejorar sus productos: no envíe información real.

## Endpoints (65 rutas)

**Sistema**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/salud` | pública | Estado del servicio |
| `GET /api/catalogos` | pública | Listas de valores (categorías, modalidades, estados, instrumentos) |
| `GET /api/openapi.json` | pública | Especificación OpenAPI 3 |

**Autenticación**

| Ruta | Acceso | Descripción |
|---|---|---|
| `POST /api/auth/login` | pública | Iniciar sesión (devuelve JWT) |
| `POST /api/auth/logout` | sesión | Cerrar sesión (revoca el token) |
| `GET /api/auth/perfil` | sesión | Usuario autenticado |
| `POST /api/usuarios` | ADMIN | Crear usuario (solo administrador) |
| `GET /api/responsables` | sesión | Usuarios que pueden ser responsables de una solicitud |

**Portal público**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/publico/ofertas` | pública | Listar ofertas vigentes (búsqueda y filtros) |
| `GET /api/publico/ofertas/:id` | pública | Detalle de una oferta vigente |
| `POST /api/publico/postulaciones` | pública | Postular a una oferta con formulario y CV (multipart/form-data, campo "cv") |

**Pruebas psicolaborales**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/publico/pruebas/:token` | pública | Ver la prueba asignada (enlace con token) |
| `POST /api/publico/pruebas/:token/respuestas` | pública | Enviar respuestas de la prueba |
| `GET /api/postulaciones/:id/pruebas/resultados` | ANALISTA / EVALUADOR (+ADMIN) | Resultados de pruebas de la postulación |
| `GET /api/pruebas/plantillas` | ANALISTA (+ADMIN) | Listar plantillas de prueba |
| `POST /api/pruebas/plantillas` | ANALISTA (+ADMIN) | Generar plantilla con IA (queda en borrador) |
| `GET /api/pruebas/plantillas/:id` | ANALISTA (+ADMIN) | Ver plantilla |
| `POST /api/pruebas/plantillas/:id/aprobar` | ANALISTA (+ADMIN) | Aprobar plantilla (revisión humana) |
| `DELETE /api/pruebas/plantillas/:id` | ANALISTA (+ADMIN) | Eliminar plantilla no asignada |
| `GET /api/pruebas/asignaciones` | ANALISTA / EVALUADOR (+ADMIN) | Listar asignaciones de pruebas |
| `POST /api/pruebas/asignaciones` | ANALISTA (+ADMIN) | Generar enlace de prueba para un candidato (el token se muestra una sola vez) |
| `DELETE /api/pruebas/asignaciones/:id` | ANALISTA (+ADMIN) | Desactivar un enlace pendiente |

**Ofertas**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/ofertas` | ANALISTA (+ADMIN) | Listar ofertas (borrador, publicadas, cerradas) |
| `POST /api/ofertas` | ANALISTA (+ADMIN) | Crear oferta |
| `GET /api/ofertas/:id` | ANALISTA / EVALUADOR (+ADMIN) | Obtener oferta |
| `PUT /api/ofertas/:id` | ANALISTA (+ADMIN) | Editar oferta |
| `POST /api/ofertas/:id/publicar` | ANALISTA (+ADMIN) | Publicar oferta |
| `POST /api/ofertas/:id/despublicar` | ANALISTA (+ADMIN) | Despublicar oferta |
| `DELETE /api/ofertas/:id` | ANALISTA (+ADMIN) | Eliminar oferta |
| `GET /api/ofertas/:id/ranking` | ANALISTA / EVALUADOR (+ADMIN) | Ranking orientativo de postulantes de la oferta |

**Solicitudes**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/solicitudes` | ANALISTA / EVALUADOR (+ADMIN) | Listar solicitudes (el evaluador solo ve las suyas) |
| `POST /api/solicitudes` | ANALISTA (+ADMIN) | Crear solicitud |
| `GET /api/solicitudes/:id` | ANALISTA / EVALUADOR (+ADMIN) | Obtener solicitud |
| `PUT /api/solicitudes/:id` | ANALISTA (+ADMIN) | Editar solicitud |
| `PATCH /api/solicitudes/:id/estado` | ANALISTA (+ADMIN) | Cambiar estado (Pendiente → En proceso → Finalizada) |
| `DELETE /api/solicitudes/:id` | ANALISTA (+ADMIN) | Eliminar solicitud |

**Candidatos**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/candidatos` | ANALISTA (+ADMIN) | Listar candidatos |
| `POST /api/candidatos` | ANALISTA (+ADMIN) | Agregar candidato (crea su carpeta) |
| `GET /api/candidatos/:id` | ANALISTA (+ADMIN) | Ficha del candidato (perfil, carpeta y documentos) |
| `PUT /api/candidatos/:id` | ANALISTA (+ADMIN) | Editar candidato |
| `DELETE /api/candidatos/:id` | ANALISTA (+ADMIN) | Eliminar candidato sin postulaciones |

**Postulaciones**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/postulaciones` | ANALISTA / EVALUADOR (+ADMIN) | Listar postulaciones (tarjetas con filtros) |
| `POST /api/postulaciones` | ANALISTA (+ADMIN) | Vincular un candidato a una oferta |
| `GET /api/postulaciones/:id` | ANALISTA / EVALUADOR (+ADMIN) | Detalle de postulación |
| `PATCH /api/postulaciones/:id/estado` | ANALISTA (+ADMIN) | Cambiar estado de la postulación |

**Documentos**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/postulaciones/:id/documentos` | ANALISTA / EVALUADOR (+ADMIN) | Documentos de la postulación |
| `GET /api/documentos/:id/descargar` | ANALISTA / EVALUADOR (+ADMIN) | Descargar un documento (acceso controlado y auditado) |

**IA de apoyo**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/postulaciones/:id/informes-ia` | ANALISTA / EVALUADOR (+ADMIN) | Informes de IA de la postulación |
| `GET /api/ia/estado` | sesión | Proveedor de IA, criterios y limitaciones |
| `POST /api/ia/informes` | ANALISTA (+ADMIN) | Generar informe de apoyo (resumen, preguntas o adecuación orientativa) |
| `GET /api/ia/informes/:id` | ANALISTA / EVALUADOR (+ADMIN) | Ver informe |
| `POST /api/ia/informes/:id/revisar` | ANALISTA (+ADMIN) | Revisión humana del informe (aceptar o rechazar con justificación) |

**Entrevistas**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/entrevistas` | ANALISTA / EVALUADOR (+ADMIN) | Agenda de entrevistas (formato calendario) |
| `GET /api/entrevistas/disponibilidad` | ANALISTA (+ADMIN) | Horarios libres de un entrevistador |
| `POST /api/entrevistas` | ANALISTA (+ADMIN) | Agendar entrevista |
| `GET /api/entrevistas/:id` | ANALISTA / EVALUADOR (+ADMIN) | Obtener entrevista |
| `PUT /api/entrevistas/:id` | ANALISTA (+ADMIN) | Reprogramar entrevista |
| `DELETE /api/entrevistas/:id` | ANALISTA (+ADMIN) | Cancelar entrevista |

**Evaluaciones**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/evaluaciones` | ANALISTA / EVALUADOR (+ADMIN) | Listar evaluaciones |
| `POST /api/evaluaciones` | EVALUADOR (+ADMIN) | Registrar evaluación (profesional evaluador asignado) |
| `GET /api/evaluaciones/:id` | ANALISTA / EVALUADOR (+ADMIN) | Obtener evaluación |
| `PUT /api/evaluaciones/:id` | EVALUADOR (+ADMIN) | Editar evaluación propia |

**Panel**

| Ruta | Acceso | Descripción |
|---|---|---|
| `GET /api/dashboard` | sesión | Contadores, series y alertas |
| `GET /api/notificaciones` | sesión | Notificaciones del usuario |
| `POST /api/notificaciones/:id/leer` | sesión | Marcar notificación como leída |

## Pruebas y cobertura

```bash
npm test          # 86 pruebas, sin dependencias
npm run coverage  # falla si la cobertura de líneas es < 85 %
```

Resultado actual: **86/86 aprobadas, 99,2 % de líneas** (ver `docs/EVIDENCIA_PRUEBAS.md`). Cubren: login/permisos/logout/expiración, ofertas (crear, publicar, filtrar), postulación con CV y validaciones, acceso a documentos, cambios de estado, agenda y evaluaciones, flujo integrado, pruebas psicolaborales por token, informes de IA con revisión humana, privacidad hacia el proveedor, adaptadores.

## Despliegue

`Dockerfile` y `render.yaml` incluidos. En un plan gratuito el disco es efímero (los CV subidos se pierden al reiniciar) y la base en memoria también: para algo persistente use Oracle + MongoDB (p. ej. Atlas) y un volumen/almacenamiento. Revise los límites vigentes de cada proveedor antes de elegirlo. Alternativa documentada: demostración local con `SEED_DEMO=true npm start`.

## Limitaciones conocidas (honestidad técnica)

- Los adaptadores **Oracle, MongoDB y Gemini se probaron con simulaciones** (pool/db/fetch falsos), no contra servicios reales; `sql/07_migracion_eva3.sql` y `mongo/pisys_mongo_v2.js` tampoco se ejecutaron en este entorno. Pruébelos primero en su XEPDB1 y en su instancia de MongoDB.
- El contenido de los CV no se analiza (no hay extracción de texto); la IA trabaja con el perfil declarado.
- Transacciones: Oracle las usa; MongoDB (instancias sin réplica) no.
- Carpetas por candidato: almacenamiento local. Integración con Google Drive/OneDrive no incluida en esta fase.
