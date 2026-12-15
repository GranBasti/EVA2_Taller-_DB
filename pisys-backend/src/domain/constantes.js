export const CATEGORIAS = ['Comercial', 'Calidad', 'Logística', 'Producción', 'Administración', 'Tecnología', 'Recursos Humanos', 'Mantención'];
export const MODALIDADES = ['presencial', 'híbrida', 'remota'];
export const ESTADOS_POSTULACION = ['Postulado', 'En Revisión', 'Aprobado', 'Rechazado'];
export const TRANSICIONES_POSTULACION = {
  Postulado: ['En Revisión', 'Rechazado'],
  'En Revisión': ['Aprobado', 'Rechazado'],
  Aprobado: [],
  Rechazado: [],
};
export const ESTADOS_SOLICITUD = ['Pendiente', 'En proceso', 'Finalizada'];
export const TRANSICIONES_SOLICITUD = { Pendiente: ['En proceso'], 'En proceso': ['Finalizada'], Finalizada: [] };
export const MODALIDADES_ENTREVISTA = ['presencial', 'virtual'];
export const INSTRUMENTOS = ['IPIP-NEO', 'ICAR', 'SJT'];
// Los roles de la base (tabla Rol) se traducen a tres roles de la aplicación.
export const ROL_APP = { Administrador: 'ADMIN', Analista: 'ANALISTA', 'Líder evaluador': 'EVALUADOR' };
export const ROLES = ['ADMIN', 'ANALISTA', 'EVALUADOR'];
export const HORAS_ENTREVISTA = Array.from({ length: 20 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
