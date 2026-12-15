// Validación estricta de lo que devuelve cualquier modelo: nada se guarda sin pasar por aquí.
import { ESCALAS } from './banco.js';

export class FormatoIAError extends Error {}

const limpio = (t, max, min = 3) => {
  if (typeof t !== 'string') throw new FormatoIAError('Se esperaba texto.');
  // quita caracteres de control y etiquetas HTML: el frontend lo muestra como texto plano
  const v = t.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  if (v.length < min) throw new FormatoIAError('Texto demasiado corto.');
  return v.slice(0, max);
};
const entero = (n, min, max) => {
  if (!Number.isInteger(n) || n < min || n > max) throw new FormatoIAError(`Número fuera de rango (${min}-${max}).`);
  return n;
};
const lista = (x, min, max) => {
  if (!Array.isArray(x) || x.length < min) throw new FormatoIAError('Lista insuficiente.');
  return x.slice(0, max);
};

export function validarPrueba(raw, instrumentos) {
  const out = {};
  if (instrumentos.includes('IPIP-NEO')) {
    const items = lista(raw?.ipip, 10, 40).map((i) => {
      if (!ESCALAS.includes(i?.escala)) throw new FormatoIAError('Escala IPIP inválida.');
      return { texto: limpio(i.texto, 200), escala: i.escala, inverso: i.inverso === true };
    });
    for (const e of ESCALAS) if (items.filter((i) => i.escala === e).length < 2) throw new FormatoIAError(`Faltan ítems de la escala ${e}.`);
    out.ipip = items;
  }
  if (instrumentos.includes('ICAR')) {
    out.icar = lista(raw?.icar, 3, 12).map((i) => {
      const opciones = lista(i?.opciones, 4, 4).map((o) => limpio(String(o), 150, 1));
      return { texto: limpio(i.texto, 300), opciones, correcta: entero(i.correcta, 0, 3) };
    });
  }
  if (instrumentos.includes('SJT')) {
    out.sjt = lista(raw?.sjt, 2, 8).map((i) => {
      const opciones = lista(i?.opciones, 4, 4).map((o) => ({ texto: limpio(o?.texto, 250), efectividad: entero(o?.efectividad, 1, 4) }));
      if (new Set(opciones.map((o) => o.efectividad)).size < 2) throw new FormatoIAError('Las opciones del SJT deben diferenciarse en efectividad.');
      return { escenario: limpio(i.escenario, 400), opciones };
    });
  }
  return out;
}

const LETRAS = ['A', 'B', 'C', 'D'];
/** Separa lo que ve el candidato (items) de lo que solo ve el servidor (clave). */
export function construirPlantilla(n) {
  const items = {};
  const clave = {};
  if (n.ipip) {
    items.ipip = n.ipip.map((i, k) => ({ id: `ipip-${k + 1}`, texto: i.texto }));
    clave.ipip = Object.fromEntries(n.ipip.map((i, k) => [`ipip-${k + 1}`, { escala: i.escala, inverso: i.inverso }]));
  }
  if (n.icar) {
    items.icar = n.icar.map((i, k) => ({ id: `icar-${k + 1}`, texto: i.texto, opciones: i.opciones }));
    clave.icar = Object.fromEntries(n.icar.map((i, k) => [`icar-${k + 1}`, i.correcta]));
  }
  if (n.sjt) {
    items.sjt = n.sjt.map((i, k) => ({ id: `sjt-${k + 1}`, escenario: i.escenario, opciones: i.opciones.map((o, j) => ({ id: LETRAS[j], texto: o.texto })) }));
    clave.sjt = Object.fromEntries(n.sjt.map((i, k) => [`sjt-${k + 1}`, Object.fromEntries(i.opciones.map((o, j) => [LETRAS[j], o.efectividad]))]));
  }
  return { items, clave };
}

export function validarResumen(raw) {
  return {
    puntosClave: lista(raw?.puntosClave, 1, 8).map((t) => limpio(t, 300)),
    fortalezas: (Array.isArray(raw?.fortalezas) ? raw.fortalezas : []).slice(0, 8).map((t) => limpio(t, 200)),
    brechas: (Array.isArray(raw?.brechas) ? raw.brechas : []).slice(0, 8).map((t) => limpio(t, 200)),
  };
}
export function validarPreguntas(raw) {
  return { preguntas: lista(raw?.preguntas, 3, 10).map((p) => ({ pregunta: limpio(p?.pregunta, 300), objetivo: limpio(p?.objetivo, 200) })) };
}
export function validarAdecuacion(raw) {
  const puntaje = Math.round(Number(raw?.puntaje));
  if (!Number.isFinite(puntaje)) throw new FormatoIAError('Puntaje inválido.');
  return {
    puntaje: Math.min(100, Math.max(0, puntaje)),
    criterios: lista(raw?.criterios, 1, 20).map((c) => ({
      criterio: limpio(c?.criterio, 300),
      cumple: ['si', 'parcial', 'no'].includes(c?.cumple) ? c.cumple : 'no',
      evidencia: limpio(c?.evidencia ?? 'Sin evidencia.', 300),
    })),
  };
}

/** Puntaje de las respuestas de un candidato (lo calcula el servidor, nunca la IA ni el navegador). */
export function puntuar(clave, respuestas) {
  const salida = {};
  if (clave.ipip) {
    const acum = {};
    for (const [id, def] of Object.entries(clave.ipip)) {
      const v = respuestas.ipip[id];
      (acum[def.escala] ??= []).push(def.inverso ? 6 - v : v);
    }
    salida.ipip = Object.fromEntries(Object.entries(acum).map(([e, vs]) => [e, Math.round(((vs.reduce((a, b) => a + b, 0) / vs.length - 1) / 4) * 100)]));
  }
  if (clave.icar) {
    const ids = Object.keys(clave.icar);
    const correctas = ids.filter((id) => respuestas.icar[id] === clave.icar[id]).length;
    salida.icar = { correctas, total: ids.length, porcentaje: Math.round((correctas / ids.length) * 100) };
  }
  if (clave.sjt) {
    const ids = Object.keys(clave.sjt);
    const suma = ids.reduce((a, id) => a + (clave.sjt[id][respuestas.sjt[id]] - 1) / 3, 0);
    salida.sjt = { porcentaje: Math.round((suma / ids.length) * 100) };
  }
  return salida;
}
