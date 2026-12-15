// Calendario mensual de entrevistas. Cada día es un botón con su cantidad de entrevistas.
import Icon from './Icon.jsx';
import { construirMes, mesSiguiente } from '../lib/calendario.js';
import { fechaLarga, hoyISO, nombreMes, plural } from '../lib/format.js';

const DIAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export default function Calendario({ anio, mes, grupos, seleccion, onSeleccion, onMes }) {
  const semanas = construirMes(anio, mes);
  const hoy = hoyISO();
  return (
    <section className="calendario" aria-label="Calendario de entrevistas">
      <header>
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-label="Mes anterior" onClick={() => onMes(mesSiguiente({ anio, mes }, -1))}>
          <Icon nombre="izquierda" tamano={16} />
        </button>
        <h2>{nombreMes(mes)} {anio}</h2>
        <button type="button" className="btn btn-sm btn-outline-secondary" aria-label="Mes siguiente" onClick={() => onMes(mesSiguiente({ anio, mes }, 1))}>
          <Icon nombre="derecha" tamano={16} />
        </button>
        <button type="button" className="btn btn-sm btn-outline-primary ms-auto" onClick={() => { const d = new Date(); onMes({ anio: d.getFullYear(), mes: d.getMonth() }); onSeleccion(hoy); }}>
          Hoy
        </button>
      </header>
      <div className="calendario-rejilla" role="grid">
        {DIAS.map((d) => <div key={d} className="dia-nombre" role="columnheader">{d}</div>)}
        {semanas.flat().map((c) => {
          const lista = grupos[c.fecha] || [];
          const clases = ['dia', c.delMes ? '' : 'fuera', c.fecha === hoy ? 'hoy' : '', c.fecha === seleccion ? 'seleccionado' : '', lista.length ? 'con-eventos' : ''].join(' ');
          return (
            <button
              key={c.fecha}
              type="button"
              role="gridcell"
              className={clases}
              aria-pressed={c.fecha === seleccion}
              aria-label={`${fechaLarga(c.fecha)}, ${lista.length ? plural(lista.length, 'entrevista', 'entrevistas') : 'sin entrevistas'}`}
              onClick={() => onSeleccion(c.fecha)}
            >
              <span className="numero">{c.dia}</span>
              {lista.length > 0 && <span className="marca">{lista.length}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
