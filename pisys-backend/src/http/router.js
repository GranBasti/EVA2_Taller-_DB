// Router y manejador HTTP: autenticación, permisos, validación y errores en un solo lugar.
import { aRespuesta, HttpError, noAutenticado, noEncontrado, sinPermiso, validacion } from './errors.js';
import { leerPeticion } from './body.js';
import { parse } from '../validation/schema.js';

const LIMITE_JSON = 200 * 1024;

function compilar(ruta) {
  const nombres = [];
  const patron = ruta.replace(/:([a-zA-Z]+)/g, (_, n) => { nombres.push(n); return '([^/]+)'; });
  return { regex: new RegExp(`^${patron}$`), nombres };
}

export function crearRouter(rutas) {
  const compiladas = rutas.map((r) => ({ ...r, ...compilar(r.ruta) }));
  return {
    rutas,
    buscar(metodo, ruta) {
      let rutaExiste = false;
      for (const r of compiladas) {
        const m = r.regex.exec(ruta);
        if (!m) continue;
        rutaExiste = true;
        if (r.metodo !== metodo) continue;
        const params = {};
        r.nombres.forEach((n, i) => { params[n] = decodeURIComponent(m[i + 1]); });
        return { ruta: r, params };
      }
      return { rutaExiste };
    },
  };
}

const CABECERAS_SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};

function enviar(res, status, body, extra = {}) {
  const esBuffer = Buffer.isBuffer(body);
  const datos = esBuffer ? body : body === undefined ? null : Buffer.from(JSON.stringify(body));
  const cabeceras = { ...CABECERAS_SEGURIDAD, ...extra };
  if (datos && !cabeceras['Content-Type']) cabeceras['Content-Type'] = 'application/json; charset=utf-8';
  if (datos) cabeceras['Content-Length'] = datos.length;
  res.writeHead(status, cabeceras);
  res.end(datos);
}

export function crearManejador({ router, config, autenticar, deps, registro = () => {} }) {
  return async function manejar(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const cors = {
      'Access-Control-Allow-Origin': config.corsOrigin,
      Vary: 'Origin',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Max-Age': '600',
    };
    try {
      if (req.method === 'OPTIONS') return enviar(res, 204, undefined, cors);
      const { ruta, params, rutaExiste } = router.buscar(req.method, url.pathname);
      if (!ruta) {
        throw rutaExiste
          ? new HttpError(405, 'METODO_NO_PERMITIDO', 'El método HTTP no está permitido en esta ruta.')
          : noEncontrado('La ruta no existe.');
      }
      let usuario = null;
      if (ruta.auth !== 'publica') {
        usuario = await autenticar(req);
        if (!usuario) throw noAutenticado();
        if (Array.isArray(ruta.auth) && usuario.rol !== 'ADMIN' && !ruta.auth.includes(usuario.rol)) throw sinPermiso();
      }
      const crudo = await leerPeticion(req, {
        limiteJson: LIMITE_JSON,
        limiteMultipart: config.maxCvBytes + 256 * 1024,
        multipart: Boolean(ruta.multipart),
      });
      let body = {};
      if (ruta.cuerpo || ruta.multipart) {
        const esquema = ruta.multipart || ruta.cuerpo;
        const r = parse(esquema, crudo.campos, { coerce: Boolean(ruta.multipart) });
        if (!r.ok) throw validacion(r.errores);
        body = r.value;
      }
      let query = {};
      if (ruta.query) {
        const r = parse(ruta.query, Object.fromEntries(url.searchParams), { coerce: true });
        if (!r.ok) throw validacion(r.errores);
        query = r.value;
      }
      const resultado = await ruta.manejador({
        params, query, body, archivos: crudo.archivos, usuario, req, deps,
        ip: req.socket?.remoteAddress || 'desconocida',
      });
      if (resultado === undefined) return enviar(res, 204, undefined, cors);
      const { status = 200, cuerpo, cabeceras = {} } = resultado;
      return enviar(res, status, cuerpo, { ...cors, ...cabeceras });
    } catch (err) {
      const { status, body } = aRespuesta(err);
      if (status === 500) registro('error', err);
      return enviar(res, status, body, cors);
    }
  };
}
