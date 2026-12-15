// PISYS EVA3 · MongoDB: documentos flexibles (perfiles, pruebas psicolaborales, informes de IA, notificaciones, bitácora).
// Uso:  mongosh "mongodb://localhost:27017" mongo/pisys_mongo_v2.js
// Es re-ejecutable: crea las colecciones con validación o actualiza el validador si ya existen.
const base = db.getSiblingDB('pisys_nosql');

function coleccion(nombre, validator) {
  if (base.getCollectionNames().includes(nombre)) {
    base.runCommand({ collMod: nombre, validator, validationLevel: 'moderate', validationAction: 'error' });
  } else {
    base.createCollection(nombre, { validator, validationLevel: 'moderate', validationAction: 'error' });
  }
}
const fecha = { bsonType: 'string', description: 'Fecha ISO 8601 (UTC)' };

// Perfil del candidato: lo que se declara y se usa como contexto (anonimizado) para la IA.
coleccion('perfiles', { $jsonSchema: { bsonType: 'object', required: ['idCandidato'], properties: {
  idCandidato: { bsonType: ['int', 'long', 'double'] }, resumen: { bsonType: 'string', maxLength: 1500 },
  habilidades: { bsonType: 'array', maxItems: 20, items: { bsonType: 'string' } },
  experiencia: { bsonType: 'array', items: { bsonType: 'object', properties: { cargo: { bsonType: 'string' }, empresa: { bsonType: 'string' }, anios: { bsonType: ['int', 'double'] } } } } } } });
base.perfiles.createIndex({ idCandidato: 1 }, { unique: true });

// Plantillas de prueba generadas por IA. 'clave' (respuestas correctas/efectividad) NUNCA sale por la API.
coleccion('plantillas', { $jsonSchema: { bsonType: 'object', required: ['idOferta', 'instrumentos', 'items', 'clave', 'estado', 'proveedor', 'creada'], properties: {
  idOferta: { bsonType: ['int', 'long', 'double'] },
  instrumentos: { bsonType: 'array', items: { enum: ['IPIP-NEO', 'ICAR', 'SJT'] } },
  estado: { enum: ['borrador', 'aprobada'] }, proveedor: { bsonType: 'string' }, modelo: { bsonType: 'string' }, creada: fecha } } });
base.plantillas.createIndex({ idOferta: 1, estado: 1 });

// Asignaciones: solo se guarda el hash SHA-256 del token del enlace, nunca el token.
coleccion('asignaciones', { $jsonSchema: { bsonType: 'object', required: ['idPostulacion', 'plantillaId', 'tokenHash', 'estado', 'expira'], properties: {
  tokenHash: { bsonType: 'string', minLength: 64, maxLength: 64 }, estado: { enum: ['pendiente', 'completada', 'revocada'] }, expira: fecha } } });
base.asignaciones.createIndex({ tokenHash: 1 }, { unique: true });
base.asignaciones.createIndex({ idPostulacion: 1 });

coleccion('resultados_pruebas', { $jsonSchema: { bsonType: 'object', required: ['idPostulacion', 'asignacionId', 'plantillaId', 'puntajes', 'fecha'], properties: { fecha } } });
base.resultados_pruebas.createIndex({ idPostulacion: 1, fecha: -1 });

// Informes de IA de apoyo: siempre nacen 'pendiente' y requieren revisión humana con justificación.
coleccion('informes_ia', { $jsonSchema: { bsonType: 'object', required: ['idPostulacion', 'tipo', 'proveedor', 'contenido', 'revision', 'fecha'], properties: {
  tipo: { enum: ['resumen', 'preguntas', 'adecuacion'] },
  revision: { bsonType: 'object', required: ['estado'], properties: { estado: { enum: ['pendiente', 'aceptado', 'rechazado'] } } } } } });
base.informes_ia.createIndex({ idPostulacion: 1, fecha: -1 });

coleccion('notificaciones', { $jsonSchema: { bsonType: 'object', required: ['tipo', 'titulo', 'mensaje', 'fecha', 'leidaPor'], properties: { leidaPor: { bsonType: 'array' }, fecha } } });
base.notificaciones.createIndex({ destinatarioRol: 1, fecha: -1 });
base.notificaciones.createIndex({ destinatarioId: 1, fecha: -1 });

// Bitácora de accesos y acciones sensibles (descarga de CV, generación/revisión de IA, cambios de estado)
coleccion('bitacora', { $jsonSchema: { bsonType: 'object', required: ['accion', 'fecha'], properties: { accion: { bsonType: 'string' }, fecha } } });
base.bitacora.createIndex({ accion: 1, fecha: -1 });

// Tokens revocados al cerrar sesión ('exp' = segundos epoch). El backend purga los vencidos en cada logout.
coleccion('revocados', { $jsonSchema: { bsonType: 'object', required: ['jti', 'exp'], properties: { jti: { bsonType: 'string' } } } });
base.revocados.createIndex({ jti: 1 }, { unique: true });

print('PISYS MongoDB v2 listo: ' + base.getCollectionNames().join(', '));
