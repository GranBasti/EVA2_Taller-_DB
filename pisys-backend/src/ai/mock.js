// Proveedor simulado: no llama a ningún servicio externo. Sirve para desarrollo, demostración sin API key y tests.
import { ICAR, IPIP, SJT } from './banco.js';
import { normalizar } from '../domain/util.js';

const palabras = (t) => normalizar(t).split(/[^a-z0-9]+/).filter((p) => p.length >= 4);

function cobertura(requisito, texto) {
  const claves = palabras(requisito);
  if (!claves.length) return 0;
  const haystack = normalizar(texto);
  return claves.filter((p) => haystack.includes(p)).length / claves.length;
}
const textoPerfil = (p) => `${p.resumen || ''} ${(p.habilidades || []).join(' ')} ${(p.experiencia || []).map((e) => `${e.cargo} ${e.empresa}`).join(' ')}`;

export function crearMock() {
  return {
    nombre: 'mock',
    modelo: 'simulado-local',
    descripcion: 'Generador local de demostración (no usa IA externa).',
    async pruebas({ instrumentos }) {
      const salida = {};
      if (instrumentos.includes('IPIP-NEO')) salida.ipip = IPIP;
      if (instrumentos.includes('ICAR')) salida.icar = ICAR;
      if (instrumentos.includes('SJT')) salida.sjt = SJT;
      return salida;
    },
    async resumen({ perfil, oferta }) {
      const texto = textoPerfil(perfil);
      const ok = oferta.requisitos.filter((r) => cobertura(r, texto) >= 0.5);
      const faltan = oferta.requisitos.filter((r) => cobertura(r, texto) < 0.5);
      const anios = (perfil.experiencia || []).reduce((a, e) => a + (e.anios || 0), 0);
      return {
        puntosClave: [
          perfil.resumen ? perfil.resumen.split(/(?<=\.)\s/)[0] : 'El perfil no incluye un resumen profesional.',
          `Habilidades declaradas: ${(perfil.habilidades || []).join(', ') || 'ninguna'}.`,
          `Años de experiencia declarados: ${anios}.`,
        ],
        fortalezas: ok.map((r) => `Menciona elementos relacionados con: ${r}`),
        brechas: faltan.map((r) => `No se observa evidencia sobre: ${r}`),
      };
    },
    async preguntas({ oferta }) {
      const dedicadas = oferta.requisitos.slice(0, 4).map((r) => ({
        pregunta: `Cuéntame una situación concreta en la que aplicaste o desarrollaste: ${r}.`,
        objetivo: 'Verificar evidencia real del requisito con un ejemplo específico.',
      }));
      return {
        preguntas: [
          ...dedicadas,
          { pregunta: 'Describe un momento de mucha presión laboral y cómo lo manejaste.', objetivo: 'Conocer su manejo de la presión y sus prioridades.' },
          { pregunta: `¿Qué te motiva a postular al cargo de ${oferta.cargo}?`, objetivo: 'Explorar motivación e intereses.' },
        ],
      };
    },
    async adecuacion({ perfil, oferta }) {
      const texto = textoPerfil(perfil);
      const criterios = oferta.requisitos.map((r) => {
        const c = cobertura(r, texto);
        return {
          criterio: r,
          cumple: c >= 0.6 ? 'si' : c >= 0.2 ? 'parcial' : 'no',
          evidencia: c >= 0.2 ? 'Hay coincidencia de términos con el perfil declarado.' : 'Sin evidencia en el perfil declarado.',
        };
      });
      const puntos = criterios.reduce((a, c) => a + (c.cumple === 'si' ? 1 : c.cumple === 'parcial' ? 0.5 : 0), 0);
      return { puntaje: Math.round((puntos / Math.max(1, criterios.length)) * 100), criterios };
    },
  };
}
