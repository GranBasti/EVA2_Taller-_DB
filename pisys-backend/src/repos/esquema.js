// Correspondencia entre entidades del dominio y tablas de Oracle (después de sql/07_migracion_eva3.sql).
// Cada columna: 'NOMBRE' o ['NOMBRE', tipo]. Tipos: fecha | ts | bool | lineas.
export const ESQUEMA = {
  roles: { tabla: 'Rol', pk: 'ID_ROL', cols: { nombre: 'NOMBRE_ROL' } },
  estados: { tabla: 'Estado', pk: 'ID_ESTADO', cols: { nombre: 'NOMBRE_ESTADO' } },
  cargos: { tabla: 'Cargo', pk: 'ID_CARGO', cols: { nombre: 'NOMBRE_CARGO', categoria: 'CATEGORIA' } },
  candidatos: {
    tabla: 'Candidato', pk: 'ID_CANDIDATO',
    cols: { nombre: 'NOMBRE', apellido: 'APELLIDO', telefono: 'TELEFONO', email: 'EMAIL', direccion: 'DIRECCION', origen: 'ORIGEN', fechaRegistro: ['FECHA_REGISTRO', 'ts'] },
  },
  empleados: {
    tabla: 'Empleado', pk: 'ID_EMPLEADO',
    cols: { nombre: 'NOMBRE', apellido: 'APELLIDO', telefono: 'TELEFONO', email: 'EMAIL', direccion: 'DIRECCION', idRol: 'ID_ROL', passwordHash: 'PASSWORD_HASH', activo: ['ACTIVO', 'bool'] },
  },
  solicitudes: {
    tabla: 'Solicitud_Cargo', pk: 'ID_SOLICITUD',
    cols: {
      titulo: 'TITULO', descripcion: 'DESCRIPCION', ubicacion: 'UBICACION', fechaCierre: ['FECHA_CIERRE', 'fecha'], observacion: 'OBSERVACION',
      idEvaluador: 'ID_EVALUADOR', publicada: ['PUBLICADA', 'bool'], fechaPublicacion: ['FECHA_PUBLICACION', 'ts'], estado: 'ESTADO', fechaSolicitud: ['FECHA_SOLICITUD', 'fecha'],
    },
  },
  ofertas: {
    tabla: 'Detalle_Solicitud_Cargo', pk: 'ID_DETALLE',
    cols: {
      idSolicitud: 'ID_SOLICITUD', idCargo: 'ID_CARGO', descripcion: 'DESCRIPCION', modalidad: 'MODALIDAD', cupos: 'CUPOS',
      funciones: ['FUNCIONES', 'lineas'], beneficios: ['BENEFICIOS', 'lineas'], sueldoMin: 'SUELDO_MIN', sueldoMax: 'SUELDO_MAX',
    },
  },
  requisitos: { tabla: 'Requisito_Cargo', pk: 'ID_REQUISITO', cols: { idOferta: 'ID_DETALLE', orden: 'ORDEN', texto: 'TEXTO' } },
  postulaciones: {
    tabla: 'Postulacion', pk: 'ID_POSTULACION',
    cols: { idCandidato: 'ID_CANDIDATO', idOferta: 'ID_DETALLE', fechaPostulacion: ['FECHA_POSTULACION', 'ts'] },
  },
  historial: {
    tabla: 'Historial_Estado_Postulacion', pk: 'ID_HISTORIAL',
    cols: { idPostulacion: 'ID_POSTULACION', idEstado: 'ID_ESTADO', fechaCambio: ['FECHA_CAMBIO', 'ts'] },
  },
  entrevistas: {
    tabla: 'Entrevista', pk: 'ID_ENTREVISTA',
    cols: { idEmpleado: 'ID_EMPLEADO', idPostulacion: 'ID_POSTULACION', fecha: ['FECHA_ENTREVISTA', 'fecha'], hora: 'HORA_INICIO', modalidad: 'MODALIDAD', enlace: 'ENLACE', notas: 'NOTAS' },
  },
  evaluaciones: {
    tabla: 'Evaluacion', pk: 'ID_EVALUACION',
    cols: { idEntrevista: 'ID_ENTREVISTA', idEmpleado: 'ID_EMPLEADO', calificacion: 'CALIFICACION', comentarios: 'COMENTARIOS' },
  },
  documentos: {
    tabla: 'Documento', pk: 'ID_DOCUMENTO',
    cols: {
      idCandidato: 'ID_CANDIDATO', idEvaluacion: 'ID_EVALUACION', idPostulacion: 'ID_POSTULACION', categoria: 'CATEGORIA',
      nombreArchivo: 'NOMBRE_ARCHIVO', tipoMime: 'TIPO_MIME', tamano: 'TAMANO', rutaArchivo: 'RUTA_ARCHIVO', fechaCarga: ['FECHA_CARGA', 'ts'],
    },
  },
  carpetas: {
    tabla: 'Carpeta_Candidato', pk: 'ID_CARPETA',
    cols: { idCandidato: 'ID_CANDIDATO', nombre: 'NOMBRE_CARPETA', ruta: 'RUTA', fechaCreacion: ['FECHA_CREACION', 'ts'] },
  },
};
