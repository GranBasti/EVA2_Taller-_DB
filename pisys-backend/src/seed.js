// Datos iniciales. Catálogos: siempre (idempotente). Demo: solo con SEED_DEMO=true, todo ficticio (no son personas reales).
import { sumarDias, reloj } from './domain/util.js';

export async function sembrarCatalogos(sql) {
  for (const nombre of ['Administrador', 'Analista', 'Líder evaluador']) {
    if (!(await sql.find('roles', { nombre })).length) await sql.insert('roles', { nombre });
  }
  for (const nombre of ['Postulado', 'En Revisión', 'Aprobado', 'Rechazado']) {
    if (!(await sql.find('estados', { nombre })).length) await sql.insert('estados', { nombre });
  }
}

export const USUARIOS_DEMO = [
  { nombre: 'Ana', apellido: 'Administradora', email: 'admin@pisys.test', rol: 'ADMIN' },
  { nombre: 'Andrea', apellido: 'Analista', email: 'analista@pisys.test', rol: 'ANALISTA' },
  { nombre: 'Esteban', apellido: 'Evaluador', email: 'evaluador@pisys.test', rol: 'EVALUADOR' },
];

export async function sembrarDemo(sv, deps) {
  const { sql, config } = deps;
  const t = reloj(deps);
  if ((await sql.find('empleados', { email: USUARIOS_DEMO[0].email })).length) return { omitido: true };
  const ids = {};
  for (const u of USUARIOS_DEMO) ids[u.rol] = (await sv.auth.crearUsuario({ ...u, password: config.seedPassword })).id;
  const analista = { id: ids.ANALISTA, rol: 'ANALISTA', nombre: 'Andrea Analista' };
  const hoy = t.hoy();

  const base = {
    idEvaluador: ids.EVALUADOR, ubicacion: 'Puerto Montt', modalidad: 'presencial', cupos: 2, fechaCierre: sumarDias(hoy, 30),
    beneficios: ['Seguro complementario de salud', 'Casino en planta'],
  };
  const o1 = await sv.ofertas.crear(analista, {
    ...base, cargo: 'Supervisor/a de Calidad', categoria: 'Calidad', sueldoMin: 1200000, sueldoMax: 1600000,
    descripcion: 'Supervisa los controles de calidad de la línea de proceso de salmón fresco y congelado.',
    funciones: ['Verificar parámetros de calidad del producto', 'Registrar desviaciones y proponer acciones correctivas'],
    requisitos: ['Título técnico o profesional en alimentos o afín', 'Experiencia en control de calidad', 'Conocimiento de HACCP'],
  });
  const o2 = await sv.ofertas.crear(analista, {
    ...base, cargo: 'Ejecutivo/a Comercial de Exportaciones', categoria: 'Comercial', modalidad: 'híbrida', cupos: 1,
    descripcion: 'Gestiona la cartera de clientes internacionales y coordina los despachos con logística.',
    funciones: ['Atender clientes de exportación', 'Coordinar despachos con logística'],
    requisitos: ['Inglés intermedio o superior', 'Experiencia en ventas internacionales'],
  });
  await sv.ofertas.crear(analista, {
    ...base, cargo: 'Analista de Logística', categoria: 'Logística', ubicacion: 'Santiago',
    descripcion: 'Planifica y controla la cadena de frío y las rutas de distribución de producto terminado.',
    funciones: ['Planificar rutas y despachos'], requisitos: ['Manejo de Excel avanzado'],
  });
  await sv.ofertas.publicar(analista, o1.id);
  await sv.ofertas.publicar(analista, o2.id);

  const personas = [
    ['Valentina', 'Rojas', 'valentina.rojas@correo.test', 'Técnica en alimentos con experiencia en control de calidad y HACCP en plantas de proceso.', ['HACCP', 'Calidad', 'Auditorías']],
    ['Matías', 'Soto', 'matias.soto@correo.test', 'Ingeniero comercial con ventas internacionales y buen nivel de inglés.', ['Ventas', 'Inglés', 'Negociación']],
    ['Camila', 'Vera', 'camila.vera@correo.test', 'Asistente administrativa con interés en calidad.', ['Excel', 'Atención de clientes']],
  ];
  const cands = [];
  for (const [nombre, apellido, email, resumen, habilidades] of personas) {
    cands.push(await sv.candidatos.crear({ nombre, apellido, email, telefono: '+56 9 5555 0000', resumen, habilidades }));
  }
  const p1 = await sv.postulaciones.vincular({ idCandidato: cands[0].id, idOferta: o1.id });
  await sv.postulaciones.vincular({ idCandidato: cands[1].id, idOferta: o2.id });
  await sv.postulaciones.vincular({ idCandidato: cands[2].id, idOferta: o1.id });
  await sv.entrevistas.programar({ idPostulacion: p1.id, idEmpleado: ids.EVALUADOR, fecha: sumarDias(hoy, 2), hora: '10:00', modalidad: 'virtual', enlace: 'https://meet.example.test/entrevista-demo' });
  return { omitido: false, usuarios: USUARIOS_DEMO.map((u) => u.email), password: config.seedPassword };
}
