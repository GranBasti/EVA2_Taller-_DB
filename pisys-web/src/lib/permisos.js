// Qué ve cada rol. Es solo comodidad de interfaz: la protección real está en el backend (403).
export const ROLES = { ADMIN: 'ADMIN', ANALISTA: 'ANALISTA', EVALUADOR: 'EVALUADOR' };

export const NOMBRE_ROL = {
  ADMIN: 'Administrador',
  ANALISTA: 'Analista de reclutamiento',
  EVALUADOR: 'Profesional evaluador',
};

export const esAdmin = (u) => u?.rol === ROLES.ADMIN;
export const esAnalista = (u) => u?.rol === ROLES.ADMIN || u?.rol === ROLES.ANALISTA;
export const esEvaluador = (u) => u?.rol === ROLES.EVALUADOR;

const TODOS = [ROLES.ADMIN, ROLES.ANALISTA, ROLES.EVALUADOR];
const GESTION = [ROLES.ADMIN, ROLES.ANALISTA];

/** Entradas del menú lateral. `roles` = quién la ve. */
export const MENU = [
  { ruta: '/panel', etiqueta: 'Panel', icono: 'panel', roles: TODOS, grupo: 'Resumen' },
  { ruta: '/ofertas', etiqueta: 'Ofertas', icono: 'maletin', roles: GESTION, grupo: 'Reclutamiento' },
  { ruta: '/solicitudes', etiqueta: 'Solicitudes', icono: 'portapapeles', roles: TODOS, grupo: 'Reclutamiento' },
  { ruta: '/candidatos', etiqueta: 'Candidatos', icono: 'personas', roles: GESTION, grupo: 'Reclutamiento' },
  { ruta: '/postulaciones', etiqueta: 'Postulaciones', icono: 'bandeja', roles: TODOS, grupo: 'Reclutamiento' },
  { ruta: '/entrevistas', etiqueta: 'Entrevistas', icono: 'calendario', roles: TODOS, grupo: 'Evaluación' },
  { ruta: '/evaluaciones', etiqueta: 'Evaluaciones', icono: 'visto', roles: TODOS, grupo: 'Evaluación' },
  { ruta: '/pruebas', etiqueta: 'Pruebas e IA', icono: 'matraz', roles: GESTION, grupo: 'Evaluación' },
  { ruta: '/usuarios', etiqueta: 'Usuarios', icono: 'escudo', roles: [ROLES.ADMIN], grupo: 'Administración' },
];

export const menuPara = (rol) => MENU.filter((m) => m.roles.includes(rol));

/** ¿Puede este rol entrar a esta ruta interna? (por prefijo del primer segmento) */
export function puedeEntrar(rol, ruta) {
  if (/^\/ofertas\/\d+$/.test(ruta)) return true; // el detalle de una oferta lo ven todos los roles internos
  const base = `/${ruta.split('/').filter(Boolean)[0] || ''}`;
  const entrada = MENU.find((m) => m.ruta === base);
  return entrada ? entrada.roles.includes(rol) : true;
}

/** Enlaces que genera el backend (alertas y notificaciones) → ruta que existe en esta app. */
export function rutaInterna(enlace) {
  if (!enlace || !enlace.startsWith('/')) return null;
  if (/^\/entrevistas\/\d+/.test(enlace)) return '/entrevistas';
  if (/^\/solicitudes\/\d+/.test(enlace)) return '/solicitudes';
  return enlace;
}
