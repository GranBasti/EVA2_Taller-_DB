import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';
import { MemoryStore } from '../src/repos/memory.js';
import { sembrarCatalogos, sembrarDemo } from '../src/seed.js';

export const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.from('contenido ficticio de prueba\n'.repeat(20))]);

/** Levanta la API completa (memoria + IA simulada + carpeta temporal) en un puerto efímero. */
export async function levantar({ env = {}, demo = true, ia, fetchFn, docsStore } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'pisys-test-'));
  const reloj = { ahora: new Date('2026-11-30T15:00:00Z') };
  const config = loadConfig({ JWT_SECRET: 'x'.repeat(40), STORAGE_DIR: dir, SEED_PASSWORD: 'Clave#12345', MAX_CV_BYTES: '20000', ...env });
  const sql = new MemoryStore();
  const docs = docsStore ?? new MemoryStore({ tipoId: 'texto' });
  const errores = [];
  const app = crearApp({ config, sql, docs, ia, fetchFn, reloj: () => reloj.ahora, registro: (n, e) => errores.push([n, e]) });
  await sembrarCatalogos(sql);
  if (demo) await sembrarDemo(app.servicios, app.deps);
  const servidor = app.servidor();
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${servidor.address().port}`;

  async function api(metodo, ruta, { token, json, form, headers = {}, crudo } = {}) {
    const h = { ...headers };
    let body;
    if (token) h.Authorization = `Bearer ${token}`;
    if (json !== undefined) { h['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
    if (crudo !== undefined) body = crudo;
    if (form) body = form;
    const r = await fetch(base + ruta, { method: metodo, headers: h, body });
    const tipo = r.headers.get('content-type') || '';
    const datos = tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, body: datos, headers: r.headers };
  }
  async function login(email) {
    const r = await api('POST', '/api/auth/login', { json: { email, password: 'Clave#12345' } });
    return r.body.token;
  }
  return {
    api, login, app, sql, docs, reloj, config, errores, dir, base,
    sv: app.servicios,
    async tokens() {
      return { admin: await login('admin@pisys.test'), analista: await login('analista@pisys.test'), evaluador: await login('evaluador@pisys.test') };
    },
    async cerrar() {
      await new Promise((ok) => servidor.close(ok));
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export function formPostulacion(extra = {}, { cv = PDF, nombreArchivo = 'cv.pdf', tipo = 'application/pdf', sinCv = false } = {}) {
  const f = new FormData();
  const campos = { idOferta: '1', nombre: 'Daniela', apellido: 'Fuentes', email: 'daniela.fuentes@correo.test', telefono: '+56 9 4444 1111', resumen: 'Técnica en alimentos', habilidades: 'HACCP, Calidad', aceptaTerminos: 'true', ...extra };
  for (const [k, v] of Object.entries(campos)) if (v !== undefined) f.append(k, v);
  if (!sinCv) f.append('cv', new Blob([cv], { type: tipo }), nombreArchivo);
  return f;
}

export const ofertaValida = (extra = {}) => ({
  cargo: 'Operario/a de Planta', categoria: 'Producción', ubicacion: 'Puerto Montt', modalidad: 'presencial', cupos: 3,
  descripcion: 'Participa en el proceso de elaboración de productos del mar en la planta.',
  funciones: ['Operar la línea de producción'], requisitos: ['Enseñanza media completa'], idEvaluador: 3, ...extra,
});
