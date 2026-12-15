// Genera la especificación OpenAPI 3.0 a partir de la tabla de rutas (no hay documentación aparte que se desactualice).
import { aJsonSchema } from './validation/schema.js';

const ERROR = { $ref: '#/components/schemas/Error' };
const respuestaError = (descripcion) => ({ description: descripcion, content: { 'application/json': { schema: ERROR } } });

function parametrosQuery(schema) {
  return Object.entries(schema.forma).map(([nombre, def]) => ({ name: nombre, in: 'query', required: !def.opcional, schema: aJsonSchema({ ...def, opcional: false }) }));
}

export function construirOpenApi(rutas, config) {
  const paths = {};
  for (const r of rutas) {
    if (r.oculta) continue;
    const ruta = r.ruta.replace(/:([a-zA-Z]+)/g, '{$1}');
    const parametros = [...[...r.ruta.matchAll(/:([a-zA-Z]+)/g)].map((m) => ({ name: m[1], in: 'path', required: true, schema: { type: m[1] === 'id' ? 'string' : 'string' } }))];
    if (r.query) parametros.push(...parametrosQuery(r.query));
    const exito = r.exito || 200;
    const protegida = r.auth !== 'publica';
    const op = {
      tags: [r.tag], summary: r.resumen, parameters: parametros,
      responses: { [exito]: exito === 204 ? { description: 'Sin contenido' } : { description: 'Operación exitosa', content: { 'application/json': { schema: { type: 'object' } } } } },
    };
    if (r.cuerpo) op.requestBody = { required: true, content: { 'application/json': { schema: aJsonSchema(r.cuerpo) } } };
    if (r.multipart) {
      const schema = aJsonSchema(r.multipart);
      schema.properties.cv = { type: 'string', format: 'binary', description: 'CV en PDF, DOC o DOCX (máx. según MAX_CV_BYTES).' };
      schema.required = [...(schema.required || []), 'cv'];
      op.requestBody = { required: true, content: { 'multipart/form-data': { schema } } };
    }
    if (r.cuerpo || r.multipart || r.query) op.responses[422] = respuestaError('Datos inválidos (VALIDACION_FALLIDA)');
    if (r.cuerpo || r.multipart) op.responses[400] = respuestaError('Solicitud mal formada (SOLICITUD_INVALIDA)');
    if (r.multipart) { op.responses[413] = respuestaError('Archivo demasiado grande'); op.responses[415] = respuestaError('Tipo de archivo no soportado'); }
    if (protegida) {
      op.security = [{ bearerAuth: [] }];
      op.responses[401] = respuestaError('No autenticado (NO_AUTENTICADO)');
      if (Array.isArray(r.auth)) {
        op.responses[403] = respuestaError('Sin permiso (SIN_PERMISO)');
        op.description = `Roles permitidos: ${r.auth.length ? `${r.auth.join(', ')} y ADMIN` : 'solo ADMIN'}.`;
      }
    }
    if (/:/.test(r.ruta) || r.metodo === 'DELETE') op.responses[404] = respuestaError('No existe (NO_ENCONTRADO)');
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(r.metodo)) op.responses[409] = respuestaError('Conflicto con las reglas de negocio (CONFLICTO)');
    (paths[ruta] ??= {})[r.metodo.toLowerCase()] = op;
  }
  return {
    openapi: '3.0.3',
    info: {
      title: 'PISYS — API de reclutamiento y evaluación', version: '3.0.0',
      description: 'Portal de empleo, gestión de ofertas, postulaciones, entrevistas y evaluaciones psicolaborales con IA de apoyo. Errores con formato único { error: { codigo, mensaje, detalles? } }.',
    },
    servers: [{ url: config.publicUrl && config.publicUrl.startsWith('http') ? '/' : '/' }],
    tags: [...new Set(rutas.filter((r) => !r.oculta).map((r) => r.tag))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Error: {
          type: 'object',
          properties: { error: { type: 'object', properties: { codigo: { type: 'string', example: 'NO_ENCONTRADO' }, mensaje: { type: 'string' }, detalles: { type: 'array', items: { type: 'object' } } }, required: ['codigo', 'mensaje'] } },
        },
      },
    },
  };
}

export const htmlSwagger = (urlSpec) => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>PISYS API — Swagger</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css"></head>
<body><div id="swagger-ui"></div>
<script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
<script>window.ui = SwaggerUIBundle({ url: '${urlSpec}', dom_id: '#swagger-ui', persistAuthorization: true });</script>
</body></html>`;
