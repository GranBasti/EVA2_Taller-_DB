// Ensamblado de la aplicación: servicios, tabla de rutas (la fuente única para el router y para OpenAPI) y servidor HTTP.
import { createServer } from 'node:http';
import { AlmacenCarpetas } from './storage/carpetas.js';
import { Limitador } from './http/limite.js';
import { crearManejador, crearRouter } from './http/router.js';
import { validacion } from './http/errors.js';
import { opcional, s } from './validation/schema.js';
import { crearMotorIA } from './ai/index.js';
import { CATEGORIAS, MODALIDADES, ESTADOS_POSTULACION, ESTADOS_SOLICITUD, INSTRUMENTOS, ROLES } from './domain/constantes.js';
import { idNumerico } from './domain/util.js';
import { crearNotificaciones } from './domain/notificaciones.js';
import { crearAuth } from './domain/auth.js';
import { crearOfertas, esquemaFiltroOfertas, esquemaOferta } from './domain/ofertas.js';
import { crearSolicitudes, esquemaEstadoSolicitud, esquemaFiltroSolicitudes, esquemaSolicitud } from './domain/solicitudes.js';
import { crearAcceso, crearDocumentos } from './domain/documentos.js';
import { crearCandidatos, esquemaCandidato, esquemaFiltroCandidatos } from './domain/candidatos.js';
import { crearPostulaciones, esquemaEstadoPostulacion, esquemaFiltroPostulaciones, esquemaPostulacionPublica, esquemaVincular } from './domain/postulaciones.js';
import {
  crearEntrevistas, esquemaDisponibilidad, esquemaEditarEvaluacion, esquemaEntrevista, esquemaEvaluacion, esquemaFiltroEntrevistas,
  esquemaFiltroEvaluaciones, esquemaReprogramar,
} from './domain/entrevistas.js';
import {
  crearPruebas, esquemaAsignar, esquemaFiltroAsignaciones, esquemaFiltroPlantillas, esquemaGenerarPlantilla, esquemaRespuestas,
} from './domain/pruebas.js';
import { crearInformes, esquemaGenerarInforme, esquemaRevision, LIMITACIONES } from './domain/informes.js';
import { crearDashboard } from './domain/dashboard.js';
import { construirOpenApi, htmlSwagger } from './openapi.js';

const esquemaLogin = s.objeto({ email: s.email({ ejemplo: 'analista@pisys.test' }), password: s.string({ min: 1, max: 200 }) });
const esquemaUsuario = s.objeto({
  nombre: s.string({ min: 2, max: 100 }), apellido: s.string({ min: 2, max: 100 }), email: s.email(),
  password: s.string({ min: 8, max: 200 }), rol: s.enumerado(ROLES),
});
const esquemaFiltroNotif = s.objeto({ soloNoLeidas: opcional(s.bool()) });

const ANALISTA = ['ANALISTA'];
const AMBOS = ['ANALISTA', 'EVALUADOR'];
const SOLO_ADMIN = [];

export function crearServicios(deps) {
  const notif = crearNotificaciones(deps);
  const ofertas = crearOfertas(deps, { notif });
  const solicitudes = crearSolicitudes(deps, { ofertas, notif });
  const acceso = crearAcceso(deps);
  const documentos = crearDocumentos(deps, { acceso });
  const candidatos = crearCandidatos(deps, { documentos });
  const postulaciones = crearPostulaciones(deps, { ofertas, documentos, candidatos, acceso, notif });
  const entrevistas = crearEntrevistas(deps, { postulaciones, solicitudes, acceso, notif });
  const pruebas = crearPruebas(deps, { ofertas, acceso, notif });
  const informes = crearInformes(deps, { ofertas, acceso });
  const dashboard = crearDashboard(deps, { ofertas, postulaciones, acceso });
  const auth = crearAuth(deps);
  return { notif, ofertas, solicitudes, acceso, documentos, candidatos, postulaciones, entrevistas, pruebas, informes, dashboard, auth };
}

const creado = (cuerpo) => ({ status: 201, cuerpo });
const ok = (cuerpo) => ({ status: 200, cuerpo });
const id = (ctx, nombre = 'id') => idNumerico(ctx.params[nombre]);

export function crearRutas(sv, deps) {
  const { config, ia } = deps;
  return [
    // ----- Sistema -----
    { metodo: 'GET', ruta: '/api/salud', auth: 'publica', tag: 'Sistema', resumen: 'Estado del servicio', manejador: async () => ok({ estado: 'ok', ia: ia.nombre, bd: config.dbMode, documentos: config.docsMode }) },
    {
      metodo: 'GET', ruta: '/api/catalogos', auth: 'publica', tag: 'Sistema', resumen: 'Listas de valores (categorías, modalidades, estados, instrumentos)',
      manejador: async () => ok({ categorias: CATEGORIAS, modalidades: MODALIDADES, estadosPostulacion: ESTADOS_POSTULACION, estadosSolicitud: ESTADOS_SOLICITUD, instrumentos: INSTRUMENTOS, roles: ROLES }),
    },
    { metodo: 'GET', ruta: '/api/openapi.json', auth: 'publica', tag: 'Sistema', resumen: 'Especificación OpenAPI 3', manejador: async () => ok(construirOpenApi(deps.router.rutas, config)) },
    {
      metodo: 'GET', ruta: '/api/docs', auth: 'publica', tag: 'Sistema', resumen: 'Documentación interactiva (Swagger UI)', oculta: true,
      manejador: async () => ({ cuerpo: Buffer.from(htmlSwagger('/api/openapi.json')), cabeceras: { 'Content-Type': 'text/html; charset=utf-8' } }),
    },

    // ----- Autenticación -----
    { metodo: 'POST', ruta: '/api/auth/login', auth: 'publica', tag: 'Autenticación', resumen: 'Iniciar sesión (devuelve JWT)', cuerpo: esquemaLogin, manejador: (c) => sv.auth.login(c.body, c.ip).then(ok) },
    { metodo: 'POST', ruta: '/api/auth/logout', auth: 'usuario', tag: 'Autenticación', resumen: 'Cerrar sesión (revoca el token)', manejador: (c) => sv.auth.logout(c.usuario).then(ok) },
    { metodo: 'GET', ruta: '/api/auth/perfil', auth: 'usuario', tag: 'Autenticación', resumen: 'Usuario autenticado', manejador: (c) => sv.auth.perfil(c.usuario).then(ok) },
    { metodo: 'POST', ruta: '/api/usuarios', auth: SOLO_ADMIN, tag: 'Autenticación', resumen: 'Crear usuario (solo administrador)', exito: 201, cuerpo: esquemaUsuario, manejador: (c) => sv.auth.crearUsuario(c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/responsables', auth: 'usuario', tag: 'Autenticación', resumen: 'Usuarios que pueden ser responsables de una solicitud', manejador: async (c) => ok({ datos: await sv.auth.responsables(c) }) },

    // ----- Portal público -----
    { metodo: 'GET', ruta: '/api/publico/ofertas', auth: 'publica', tag: 'Portal público', resumen: 'Listar ofertas vigentes (búsqueda y filtros)', query: esquemaFiltroOfertas, manejador: (c) => sv.ofertas.listarPublico(c.query).then(ok) },
    { metodo: 'GET', ruta: '/api/publico/ofertas/:id', auth: 'publica', tag: 'Portal público', resumen: 'Detalle de una oferta vigente', manejador: (c) => sv.ofertas.detallePublico(id(c)).then(ok) },
    {
      metodo: 'POST', ruta: '/api/publico/postulaciones', auth: 'publica', tag: 'Portal público', exito: 201, multipart: esquemaPostulacionPublica,
      resumen: 'Postular a una oferta con formulario y CV (multipart/form-data, campo "cv")',
      async manejador(c) {
        deps.limites.postulacion.consumir(c.ip);
        const cv = c.archivos.find((a) => a.campo === 'cv');
        if (!cv) throw validacion([{ campo: 'cv', mensaje: 'Debes adjuntar tu CV (PDF, DOC o DOCX).' }]);
        return creado(await sv.postulaciones.postularPublico(c.body, cv));
      },
    },
    { metodo: 'GET', ruta: '/api/publico/pruebas/:token', auth: 'publica', tag: 'Pruebas psicolaborales', resumen: 'Ver la prueba asignada (enlace con token)', manejador: (c) => { deps.limites.publico.consumir(c.ip); return sv.pruebas.verPublica(c.params.token).then(ok); } },
    {
      metodo: 'POST', ruta: '/api/publico/pruebas/:token/respuestas', auth: 'publica', tag: 'Pruebas psicolaborales', resumen: 'Enviar respuestas de la prueba', cuerpo: esquemaRespuestas,
      manejador: (c) => { deps.limites.publico.consumir(c.ip); return sv.pruebas.responderPublica(c.params.token, c.body).then(ok); },
    },

    // ----- Ofertas -----
    { metodo: 'GET', ruta: '/api/ofertas', auth: ANALISTA, tag: 'Ofertas', resumen: 'Listar ofertas (borrador, publicadas, cerradas)', query: esquemaFiltroOfertas, manejador: (c) => sv.ofertas.listarInterno(c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/ofertas', auth: ANALISTA, tag: 'Ofertas', resumen: 'Crear oferta', exito: 201, cuerpo: esquemaOferta, manejador: (c) => sv.ofertas.crear(c.usuario, c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/ofertas/:id', auth: AMBOS, tag: 'Ofertas', resumen: 'Obtener oferta', manejador: (c) => sv.ofertas.obtener(id(c)).then(ok) },
    { metodo: 'PUT', ruta: '/api/ofertas/:id', auth: ANALISTA, tag: 'Ofertas', resumen: 'Editar oferta', cuerpo: esquemaOferta, manejador: (c) => sv.ofertas.editar(id(c), c.body).then(ok) },
    { metodo: 'POST', ruta: '/api/ofertas/:id/publicar', auth: ANALISTA, tag: 'Ofertas', resumen: 'Publicar oferta', manejador: (c) => sv.ofertas.publicar(c.usuario, id(c)).then(ok) },
    { metodo: 'POST', ruta: '/api/ofertas/:id/despublicar', auth: ANALISTA, tag: 'Ofertas', resumen: 'Despublicar oferta', manejador: (c) => sv.ofertas.despublicar(id(c)).then(ok) },
    { metodo: 'DELETE', ruta: '/api/ofertas/:id', auth: ANALISTA, tag: 'Ofertas', resumen: 'Eliminar oferta', exito: 204, manejador: async (c) => { await sv.ofertas.eliminar(id(c)); } },
    { metodo: 'GET', ruta: '/api/ofertas/:id/ranking', auth: AMBOS, tag: 'Ofertas', resumen: 'Ranking orientativo de postulantes de la oferta', manejador: (c) => sv.informes.ranking(c.usuario, id(c)).then(ok) },

    // ----- Solicitudes -----
    { metodo: 'GET', ruta: '/api/solicitudes', auth: AMBOS, tag: 'Solicitudes', resumen: 'Listar solicitudes (el evaluador solo ve las suyas)', query: esquemaFiltroSolicitudes, manejador: (c) => sv.solicitudes.listar(c.usuario, c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/solicitudes', auth: ANALISTA, tag: 'Solicitudes', resumen: 'Crear solicitud', exito: 201, cuerpo: esquemaSolicitud, manejador: (c) => sv.solicitudes.crear(c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/solicitudes/:id', auth: AMBOS, tag: 'Solicitudes', resumen: 'Obtener solicitud', manejador: (c) => sv.solicitudes.obtener(c.usuario, id(c)).then(ok) },
    { metodo: 'PUT', ruta: '/api/solicitudes/:id', auth: ANALISTA, tag: 'Solicitudes', resumen: 'Editar solicitud', cuerpo: esquemaSolicitud, manejador: (c) => sv.solicitudes.actualizar(id(c), c.body).then(ok) },
    { metodo: 'PATCH', ruta: '/api/solicitudes/:id/estado', auth: ANALISTA, tag: 'Solicitudes', resumen: 'Cambiar estado (Pendiente → En proceso → Finalizada)', cuerpo: esquemaEstadoSolicitud, manejador: (c) => sv.solicitudes.cambiarEstado(c.usuario, id(c), c.body).then(ok) },
    { metodo: 'DELETE', ruta: '/api/solicitudes/:id', auth: ANALISTA, tag: 'Solicitudes', resumen: 'Eliminar solicitud', exito: 204, manejador: async (c) => { await sv.solicitudes.eliminar(id(c)); } },

    // ----- Candidatos -----
    { metodo: 'GET', ruta: '/api/candidatos', auth: ANALISTA, tag: 'Candidatos', resumen: 'Listar candidatos', query: esquemaFiltroCandidatos, manejador: (c) => sv.candidatos.listar(c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/candidatos', auth: ANALISTA, tag: 'Candidatos', resumen: 'Agregar candidato (crea su carpeta)', exito: 201, cuerpo: esquemaCandidato, manejador: (c) => sv.candidatos.crear(c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/candidatos/:id', auth: ANALISTA, tag: 'Candidatos', resumen: 'Ficha del candidato (perfil, carpeta y documentos)', manejador: (c) => sv.candidatos.obtener(id(c)).then(ok) },
    { metodo: 'PUT', ruta: '/api/candidatos/:id', auth: ANALISTA, tag: 'Candidatos', resumen: 'Editar candidato', cuerpo: esquemaCandidato, manejador: (c) => sv.candidatos.actualizar(id(c), c.body).then(ok) },
    { metodo: 'DELETE', ruta: '/api/candidatos/:id', auth: ANALISTA, tag: 'Candidatos', resumen: 'Eliminar candidato sin postulaciones', exito: 204, manejador: async (c) => { await sv.candidatos.eliminar(id(c)); } },

    // ----- Postulaciones -----
    { metodo: 'GET', ruta: '/api/postulaciones', auth: AMBOS, tag: 'Postulaciones', resumen: 'Listar postulaciones (tarjetas con filtros)', query: esquemaFiltroPostulaciones, manejador: (c) => sv.postulaciones.listar(c.usuario, c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/postulaciones', auth: ANALISTA, tag: 'Postulaciones', resumen: 'Vincular un candidato a una oferta', exito: 201, cuerpo: esquemaVincular, manejador: (c) => sv.postulaciones.vincular(c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/postulaciones/:id', auth: AMBOS, tag: 'Postulaciones', resumen: 'Detalle de postulación', manejador: (c) => sv.postulaciones.obtener(c.usuario, id(c)).then(ok) },
    { metodo: 'PATCH', ruta: '/api/postulaciones/:id/estado', auth: ANALISTA, tag: 'Postulaciones', resumen: 'Cambiar estado de la postulación', cuerpo: esquemaEstadoPostulacion, manejador: (c) => sv.postulaciones.cambiarEstado(c.usuario, id(c), c.body).then(ok) },
    { metodo: 'GET', ruta: '/api/postulaciones/:id/documentos', auth: AMBOS, tag: 'Documentos', resumen: 'Documentos de la postulación', manejador: async (c) => ok({ datos: await sv.documentos.listarPorPostulacion(c.usuario, id(c)) }) },
    {
      metodo: 'GET', ruta: '/api/documentos/:id/descargar', auth: AMBOS, tag: 'Documentos', resumen: 'Descargar un documento (acceso controlado y auditado)',
      async manejador(c) {
        const { datos, cabeceras } = await sv.documentos.descargar(c.usuario, id(c));
        return { cuerpo: datos, cabeceras };
      },
    },
    { metodo: 'GET', ruta: '/api/postulaciones/:id/pruebas/resultados', auth: AMBOS, tag: 'Pruebas psicolaborales', resumen: 'Resultados de pruebas de la postulación', manejador: (c) => sv.pruebas.resultados(c.usuario, id(c)).then(ok) },
    { metodo: 'GET', ruta: '/api/postulaciones/:id/informes-ia', auth: AMBOS, tag: 'IA de apoyo', resumen: 'Informes de IA de la postulación', manejador: (c) => sv.informes.listar(c.usuario, id(c)).then(ok) },

    // ----- Entrevistas y evaluaciones -----
    { metodo: 'GET', ruta: '/api/entrevistas', auth: AMBOS, tag: 'Entrevistas', resumen: 'Agenda de entrevistas (formato calendario)', query: esquemaFiltroEntrevistas, manejador: (c) => sv.entrevistas.listar(c.usuario, c.query).then(ok) },
    { metodo: 'GET', ruta: '/api/entrevistas/disponibilidad', auth: ANALISTA, tag: 'Entrevistas', resumen: 'Horarios libres de un entrevistador', query: esquemaDisponibilidad, manejador: (c) => sv.entrevistas.disponibilidad(c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/entrevistas', auth: ANALISTA, tag: 'Entrevistas', resumen: 'Agendar entrevista', exito: 201, cuerpo: esquemaEntrevista, manejador: (c) => sv.entrevistas.programar(c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/entrevistas/:id', auth: AMBOS, tag: 'Entrevistas', resumen: 'Obtener entrevista', manejador: (c) => sv.entrevistas.obtener(c.usuario, id(c)).then(ok) },
    { metodo: 'PUT', ruta: '/api/entrevistas/:id', auth: ANALISTA, tag: 'Entrevistas', resumen: 'Reprogramar entrevista', cuerpo: esquemaReprogramar, manejador: (c) => sv.entrevistas.reprogramar(id(c), c.body).then(ok) },
    { metodo: 'DELETE', ruta: '/api/entrevistas/:id', auth: ANALISTA, tag: 'Entrevistas', resumen: 'Cancelar entrevista', exito: 204, manejador: async (c) => { await sv.entrevistas.cancelar(id(c)); } },
    { metodo: 'GET', ruta: '/api/evaluaciones', auth: AMBOS, tag: 'Evaluaciones', resumen: 'Listar evaluaciones', query: esquemaFiltroEvaluaciones, manejador: (c) => sv.entrevistas.listarEvaluaciones(c.usuario, c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/evaluaciones', auth: ['EVALUADOR'], tag: 'Evaluaciones', resumen: 'Registrar evaluación (profesional evaluador asignado)', exito: 201, cuerpo: esquemaEvaluacion, manejador: (c) => sv.entrevistas.evaluar(c.usuario, c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/evaluaciones/:id', auth: AMBOS, tag: 'Evaluaciones', resumen: 'Obtener evaluación', manejador: (c) => sv.entrevistas.obtenerEvaluacion(c.usuario, id(c)).then(ok) },
    { metodo: 'PUT', ruta: '/api/evaluaciones/:id', auth: ['EVALUADOR'], tag: 'Evaluaciones', resumen: 'Editar evaluación propia', cuerpo: esquemaEditarEvaluacion, manejador: (c) => sv.entrevistas.editarEvaluacion(c.usuario, id(c), c.body).then(ok) },

    // ----- Pruebas psicolaborales -----
    { metodo: 'GET', ruta: '/api/pruebas/plantillas', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Listar plantillas de prueba', query: esquemaFiltroPlantillas, manejador: (c) => sv.pruebas.listarPlantillas(c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/pruebas/plantillas', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Generar plantilla con IA (queda en borrador)', exito: 201, cuerpo: esquemaGenerarPlantilla, manejador: (c) => sv.pruebas.generarPlantilla(c.usuario, c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/pruebas/plantillas/:id', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Ver plantilla', manejador: (c) => sv.pruebas.obtenerPlantilla(c.params.id).then(ok) },
    { metodo: 'POST', ruta: '/api/pruebas/plantillas/:id/aprobar', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Aprobar plantilla (revisión humana)', manejador: (c) => sv.pruebas.aprobarPlantilla(c.usuario, c.params.id).then(ok) },
    { metodo: 'DELETE', ruta: '/api/pruebas/plantillas/:id', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Eliminar plantilla no asignada', exito: 204, manejador: async (c) => { await sv.pruebas.eliminarPlantilla(c.params.id); } },
    { metodo: 'GET', ruta: '/api/pruebas/asignaciones', auth: AMBOS, tag: 'Pruebas psicolaborales', resumen: 'Listar asignaciones de pruebas', query: esquemaFiltroAsignaciones, manejador: (c) => sv.pruebas.listarAsignaciones(c.usuario, c.query).then(ok) },
    { metodo: 'POST', ruta: '/api/pruebas/asignaciones', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Generar enlace de prueba para un candidato (el token se muestra una sola vez)', exito: 201, cuerpo: esquemaAsignar, manejador: (c) => sv.pruebas.asignar(c.usuario, c.body).then(creado) },
    { metodo: 'DELETE', ruta: '/api/pruebas/asignaciones/:id', auth: ANALISTA, tag: 'Pruebas psicolaborales', resumen: 'Desactivar un enlace pendiente', manejador: (c) => sv.pruebas.revocar(c.params.id).then(ok) },

    // ----- IA de apoyo -----
    {
      metodo: 'GET', ruta: '/api/ia/estado', auth: 'usuario', tag: 'IA de apoyo', resumen: 'Proveedor de IA, criterios y limitaciones',
      manejador: async () => ok({ proveedor: ia.nombre, modelo: ia.modelo, descripcion: ia.descripcion, limitaciones: LIMITACIONES, revisionHumanaObligatoria: true, datosEnviados: 'Solo datos anónimos del perfil (sin nombre, correo ni teléfono) y los requisitos del cargo.' }),
    },
    { metodo: 'POST', ruta: '/api/ia/informes', auth: ANALISTA, tag: 'IA de apoyo', resumen: 'Generar informe de apoyo (resumen, preguntas o adecuación orientativa)', exito: 201, cuerpo: esquemaGenerarInforme, manejador: (c) => sv.informes.generar(c.usuario, c.body).then(creado) },
    { metodo: 'GET', ruta: '/api/ia/informes/:id', auth: AMBOS, tag: 'IA de apoyo', resumen: 'Ver informe', manejador: (c) => sv.informes.obtener(c.usuario, c.params.id).then(ok) },
    { metodo: 'POST', ruta: '/api/ia/informes/:id/revisar', auth: ANALISTA, tag: 'IA de apoyo', resumen: 'Revisión humana del informe (aceptar o rechazar con justificación)', cuerpo: esquemaRevision, manejador: (c) => sv.informes.revisar(c.usuario, c.params.id, c.body).then(ok) },

    // ----- Panel y notificaciones -----
    { metodo: 'GET', ruta: '/api/dashboard', auth: 'usuario', tag: 'Panel', resumen: 'Contadores, series y alertas', manejador: (c) => sv.dashboard.resumen(c.usuario).then(ok) },
    { metodo: 'GET', ruta: '/api/notificaciones', auth: 'usuario', tag: 'Panel', resumen: 'Notificaciones del usuario', query: esquemaFiltroNotif, manejador: async (c) => ok({ datos: await sv.notif.listar(c.usuario, c.query) }) },
    { metodo: 'POST', ruta: '/api/notificaciones/:id/leer', auth: 'usuario', tag: 'Panel', resumen: 'Marcar notificación como leída', manejador: (c) => sv.notif.marcarLeida(c.usuario, c.params.id).then(ok) },
  ];
}

/** Construye todo. Los stores, el motor de IA y el reloj se pueden inyectar (así los tests no necesitan servicios externos). */
export function crearApp({ config, sql, docs, ia, almacen, reloj, registro = () => {}, fetchFn } = {}) {
  const deps = {
    config, sql, docs, reloj, registro,
    almacen: almacen ?? new AlmacenCarpetas(config.storageDir),
    ia: ia ?? crearMotorIA(config, fetchFn),
    limites: {
      login: new Limitador({ max: 5, ventanaMs: 15 * 60 * 1000, ahora: reloj ? () => reloj().getTime() : undefined }),
      postulacion: new Limitador({ max: 20, ventanaMs: 60 * 60 * 1000 }),
      publico: new Limitador({ max: 120, ventanaMs: 15 * 60 * 1000 }),
    },
  };
  const servicios = crearServicios(deps);
  deps.router = crearRouter(crearRutas(servicios, deps));
  const manejar = crearManejador({ router: deps.router, config, autenticar: (req) => servicios.auth.autenticar(req), deps, registro });
  return {
    deps, servicios, manejar,
    servidor: () => createServer(manejar),
  };
}
