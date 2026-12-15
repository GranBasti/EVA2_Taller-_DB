// Pruebas de integración: la app completa con una API simulada (fetch), sin red ni backend.
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { error, llamadas, montar, reiniciar, simularApi, USUARIOS } from '../../test/utils.jsx';

const DASHBOARD = {
  contadores: { postulaciones: 5, entrevistasProximas: 2, ofertasPublicadas: 3, ofertasBorrador: 1, candidatos: 5, solicitudes: { 'En proceso': 2 }, evaluacionesPendientes: 0, pruebasPendientes: 1 },
  postulacionesPorEstado: { Nueva: 3, 'En Revisión': 2 },
  postulacionesPorSemana: [{ desde: '2026-11-23', total: 2 }, { desde: '2026-11-30', total: 3 }],
  alertas: [],
  proximasEntrevistas: [],
};
const base = (usuario) => ({
  'GET /api/auth/perfil': usuario,
  'GET /api/notificaciones': { datos: [] },
  'GET /api/dashboard': DASHBOARD,
});

beforeEach(() => reiniciar());
afterEach(() => reiniciar());

describe('acceso y permisos', () => {
  it('sin sesión, una ruta interna lleva al login recordando el destino', async () => {
    simularApi();
    montar('/ofertas');
    await screen.findByRole('heading', { name: 'Ingreso del equipo' });
    expect(window.location.pathname).toBe('/login');
    expect(decodeURIComponent(window.location.search)).toContain('siguiente=/ofertas');
  });

  it('login correcto lleva al panel con el menú del rol', async () => {
    simularApi({ ...base(USUARIOS.analista), 'POST /api/auth/login': { token: 'tk', usuario: USUARIOS.analista } });
    montar('/login');
    fireEvent.change(await screen.findByLabelText('Correo'), { target: { value: 'analista@pisys.test' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'Pisys#2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    await screen.findByRole('heading', { name: 'Hola, Andrea' });
    expect(window.location.pathname).toBe('/panel');
    expect(screen.getByRole('link', { name: 'Ofertas' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Usuarios/ })).not.toBeInTheDocument();
  });

  it('credenciales inválidas muestran el mensaje de la API y no entran', async () => {
    simularApi({ 'POST /api/auth/login': error(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos.') });
    montar('/login');
    fireEvent.change(await screen.findByLabelText('Correo'), { target: { value: 'a@b.cl' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'mala' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.');
    expect(window.location.pathname).toBe('/login');
  });

  it('el login exige correo y contraseña antes de llamar a la API', async () => {
    const f = simularApi();
    montar('/login');
    fireEvent.click(await screen.findByRole('button', { name: 'Ingresar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribe tu correo y tu contraseña.');
    expect(llamadas(f, 'POST', '/api/auth/login')).toHaveLength(0);
  });

  it('un evaluador no entra a /ofertas ni ve esa opción en el menú', async () => {
    simularApi(base(USUARIOS.evaluador));
    montar('/ofertas', { usuario: true });
    await screen.findByText('No tienes acceso a esta sección');
    expect(screen.queryByRole('link', { name: /^Ofertas/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Evaluaciones/ })).toBeInTheDocument();
  });

  it('solo el administrador entra a /usuarios', async () => {
    simularApi(base(USUARIOS.analista));
    montar('/usuarios', { usuario: true });
    await screen.findByText('No tienes acceso a esta sección');
  });

  it('cerrar sesión vuelve al login', async () => {
    simularApi({ ...base(USUARIOS.admin), 'POST /api/auth/logout': {} });
    montar('/panel', { usuario: true });
    await screen.findByRole('heading', { name: 'Hola, Ana' });
    fireEvent.click(screen.getByLabelText('Cerrar sesión'));
    await screen.findByRole('heading', { name: 'Ingreso del equipo' });
    expect(sessionStorage.getItem('pisys.token')).toBeNull();
  });

  it('una ruta inexistente muestra la página de no encontrada', async () => {
    simularApi();
    montar('/no-existe');
    await screen.findByText('No encontramos esta página');
  });

  it('la raíz lleva al portal público', async () => {
    simularApi({ 'GET /api/publico/ofertas': { datos: [], pagina: 1, paginas: 1, total: 0 } });
    montar('/');
    await waitFor(() => expect(window.location.pathname).toBe('/portal'));
  });
});

describe('panel', () => {
  it('muestra los contadores que devuelve la API', async () => {
    simularApi(base(USUARIOS.analista));
    montar('/panel', { usuario: true });
    await screen.findByText('Entrevistas próximas');
    expect(screen.getByText('Candidatos registrados')).toBeInTheDocument();
    expect(screen.getByText('Sin alertas por ahora. Nada vence ni espera revisión.')).toBeInTheDocument();
  });
  it('si la API falla, ofrece reintentar', async () => {
    const f = simularApi({ ...base(USUARIOS.analista), 'GET /api/dashboard': error(500, 'ERROR_INTERNO', 'Error interno del servidor.') });
    montar('/panel', { usuario: true });
    await screen.findByText('Error interno del servidor.');
    fireEvent.click(screen.getByText('Reintentar'));
    await waitFor(() => expect(llamadas(f, 'GET', '/api/dashboard').length).toBeGreaterThan(1));
  });
});

describe('usuarios (administrador)', () => {
  const rutas = base(USUARIOS.admin);
  const llenar = () => {
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Luz' } });
    fireEvent.change(screen.getByLabelText(/^Apellido/), { target: { value: 'Mora' } });
    fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: 'luz@pisys.test' } });
  };
  it('valida en el navegador y limpia el error al corregir', async () => {
    const f = simularApi(rutas);
    montar('/usuarios', { usuario: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Crear usuario' }));
    expect(screen.getByText('Escribe el nombre.')).toBeInTheDocument();
    expect(screen.getByText('Escribe una contraseña.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Luz' } });
    expect(screen.queryByText('Escribe el nombre.')).not.toBeInTheDocument();
    expect(llamadas(f, 'POST', '/api/usuarios')).toHaveLength(0);
  });
  it('rechaza contraseñas débiles', async () => {
    simularApi(rutas);
    montar('/usuarios', { usuario: true });
    await screen.findByRole('button', { name: 'Crear usuario' });
    llenar();
    fireEvent.change(screen.getByLabelText(/^Contraseña/), { target: { value: 'corta1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(screen.getByText('Usa al menos 8 caracteres, con letras y números.')).toBeInTheDocument();
  });
  it('crea el usuario y limpia el formulario', async () => {
    const f = simularApi({ ...rutas, 'POST /api/usuarios': { id: 9 } });
    montar('/usuarios', { usuario: true });
    await screen.findByRole('button', { name: 'Crear usuario' });
    llenar();
    fireEvent.change(screen.getByLabelText(/^Contraseña/), { target: { value: 'Segura2026' } });
    fireEvent.change(screen.getByLabelText(/^Rol/), { target: { value: 'EVALUADOR' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    await screen.findByText(/Usuario creado: luz@pisys.test/);
    const cuerpo = JSON.parse(llamadas(f, 'POST', '/api/usuarios')[0][1].body);
    expect(cuerpo).toEqual({ nombre: 'Luz', apellido: 'Mora', email: 'luz@pisys.test', password: 'Segura2026', rol: 'EVALUADOR' });
    expect(screen.getByLabelText(/^Nombre/)).toHaveValue('');
  });
  it('muestra los errores por campo que devuelve la API', async () => {
    simularApi({ ...rutas, 'POST /api/usuarios': error(409, 'CONFLICTO', 'Ya existe', []), });
    montar('/usuarios', { usuario: true });
    await screen.findByRole('button', { name: 'Crear usuario' });
    llenar();
    fireEvent.change(screen.getByLabelText(/^Contraseña/), { target: { value: 'Segura2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe');
  });
});

describe('candidatos', () => {
  it('el formulario es una página aparte y crea al candidato', async () => {
    const f = simularApi({ ...base(USUARIOS.analista), 'POST /api/candidatos': { id: 77 }, 'GET /api/candidatos/77': { id: 77, nombre: 'Ana', apellido: 'Soto', email: 'a@b.cl', habilidades: [], postulaciones: [], documentos: [] } });
    montar('/candidatos/nuevo', { usuario: true });
    await screen.findByRole('heading', { name: 'Agregar candidato' });
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText(/^Apellido/), { target: { value: 'Soto' } });
    fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: 'a@b.cl' } });
    fireEvent.change(screen.getByLabelText('Habilidades'), { target: { value: 'Excel, Trabajo en equipo, ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar candidato' }));
    await waitFor(() => expect(window.location.pathname).toBe('/candidatos/77'));
    const cuerpo = JSON.parse(llamadas(f, 'POST', '/api/candidatos')[0][1].body);
    expect(cuerpo).toMatchObject({ nombre: 'Ana', apellido: 'Soto', email: 'a@b.cl', habilidades: ['Excel', 'Trabajo en equipo'] });
    expect(cuerpo.telefono).toBeUndefined();
  });
  it('no envía nada si el formulario tiene errores', async () => {
    const f = simularApi(base(USUARIOS.analista));
    montar('/candidatos/nuevo', { usuario: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar candidato' }));
    expect(screen.getByText('Escribe el nombre.')).toBeInTheDocument();
    expect(screen.getByText('Escribe el correo.')).toBeInTheDocument();
    expect(llamadas(f, 'POST', '/api/candidatos')).toHaveLength(0);
  });
  it('muestra el error de validación que devuelve el servidor junto al campo', async () => {
    simularApi({ ...base(USUARIOS.analista), 'POST /api/candidatos': error(422, 'VALIDACION', 'Datos inválidos', [{ campo: 'email', mensaje: 'Ya existe un candidato con ese correo.' }]) });
    montar('/candidatos/nuevo', { usuario: true });
    await screen.findByRole('heading', { name: 'Agregar candidato' });
    fireEvent.change(screen.getByLabelText(/^Nombre/), { target: { value: 'Ana' } });
    fireEvent.change(screen.getByLabelText(/^Apellido/), { target: { value: 'Soto' } });
    fireEvent.change(screen.getByLabelText(/^Correo/), { target: { value: 'a@b.cl' } });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar candidato' }));
    expect(await screen.findByText('Ya existe un candidato con ese correo.')).toBeInTheDocument();
  });
});

describe('solicitudes', () => {
  const lista = { datos: [{ id: 1, titulo: 'Reposición planta Calbuco', cargos: ['Operario/a'], responsable: 'Esteban Evaluador', totalOfertas: 1, totalPostulaciones: 4, fechaCierre: '2026-12-20', estado: 'Pendiente' }], pagina: 1, paginas: 1, total: 1 };
  const rutas = (usuario) => ({ ...base(usuario), 'GET /api/solicitudes': lista, 'GET /api/responsables': { datos: [{ id: 2, nombre: 'Esteban Evaluador' }] } });

  it('el analista cambia el estado desde la tabla', async () => {
    const f = simularApi({ ...rutas(USUARIOS.analista), 'PATCH /api/solicitudes/1/estado': {} });
    montar('/solicitudes', { usuario: true });
    const sel = await screen.findByLabelText('Estado de Reposición planta Calbuco');
    fireEvent.change(sel, { target: { value: 'En proceso' } });
    await screen.findByText('Solicitud en estado "En proceso".');
    expect(JSON.parse(llamadas(f, 'PATCH', '/api/solicitudes/1/estado')[0][1].body)).toEqual({ estado: 'En proceso' });
  });
  it('crear exige título y responsable', async () => {
    const f = simularApi(rutas(USUARIOS.analista));
    montar('/solicitudes', { usuario: true });
    fireEvent.click(await screen.findByRole('button', { name: /Nueva solicitud/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Nueva solicitud' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Crear solicitud' }));
    expect(within(dialogo).getByText('Escribe el título de la solicitud.')).toBeInTheDocument();
    expect(within(dialogo).getByText('Elige quién será la persona responsable.')).toBeInTheDocument();
    expect(llamadas(f, 'POST', '/api/solicitudes')).toHaveLength(0);
  });
  it('crea una solicitud y recarga la lista', async () => {
    const f = simularApi({ ...rutas(USUARIOS.analista), 'POST /api/solicitudes': { id: 5 } });
    montar('/solicitudes', { usuario: true });
    fireEvent.click(await screen.findByRole('button', { name: /Nueva solicitud/ }));
    const dialogo = await screen.findByRole('dialog', { name: 'Nueva solicitud' });
    fireEvent.change(within(dialogo).getByLabelText(/^Título/), { target: { value: 'Turno noche' } });
    await within(dialogo).findByRole('option', { name: 'Esteban Evaluador' });
    fireEvent.change(within(dialogo).getByLabelText(/^Responsable/), { target: { value: '2' } });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Crear solicitud' }));
    await screen.findByText('Solicitud creada.');
    expect(JSON.parse(llamadas(f, 'POST', '/api/solicitudes')[0][1].body)).toEqual({ titulo: 'Turno noche', idEvaluador: 2 });
    await waitFor(() => expect(llamadas(f, 'GET', '/api/solicitudes').length).toBeGreaterThan(1));
  });
  it('eliminar pide confirmación y muestra el rechazo del servidor', async () => {
    simularApi({ ...rutas(USUARIOS.analista), 'DELETE /api/solicitudes/1': error(409, 'CONFLICTO', 'La solicitud tiene postulaciones.') });
    montar('/solicitudes', { usuario: true });
    fireEvent.click(await screen.findByLabelText('Eliminar Reposición planta Calbuco'));
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar solicitud' }));
    await screen.findByText('La solicitud tiene postulaciones.');
  });
  it('el evaluador solo ve la lista, sin acciones de edición', async () => {
    simularApi(rutas(USUARIOS.evaluador));
    montar('/solicitudes', { usuario: true });
    await screen.findByText('Reposición planta Calbuco');
    expect(screen.queryByRole('button', { name: /Nueva solicitud/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Editar /)).not.toBeInTheDocument();
    expect(screen.getByText('Pendiente', { selector: 'span' })).toBeInTheDocument();
  });
  it('sin resultados muestra un estado vacío con indicación', async () => {
    simularApi({ ...rutas(USUARIOS.analista), 'GET /api/solicitudes': { datos: [], pagina: 1, paginas: 1, total: 0 } });
    montar('/solicitudes', { usuario: true });
    await screen.findByText('No hay solicitudes con estos filtros');
  });
});
