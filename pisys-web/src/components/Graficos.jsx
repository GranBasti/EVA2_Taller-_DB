// Gráficos en SVG, sin librerías. Cada uno trae una descripción textual para lectores de pantalla.

/** Dona: datos = [{ etiqueta, valor, color }]. */
export function Dona({ datos, titulo = 'Distribución' }) {
  const total = datos.reduce((s, d) => s + d.valor, 0);
  let acumulado = 0;
  const resumen = datos.map((d) => `${d.etiqueta}: ${d.valor}`).join(', ');
  return (
    <div className="dona">
      <svg viewBox="0 0 42 42" role="img" aria-label={`${titulo}. ${resumen}`}>
        <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--linea)" strokeWidth="5" />
        {total > 0 && datos.map((d) => {
          if (d.valor === 0) return null;
          const largo = (d.valor / total) * 100;
          const trazo = (
            <circle
              key={d.etiqueta}
              cx="21" cy="21" r="15.9155" fill="none" stroke={d.color} strokeWidth="5"
              strokeDasharray={`${largo} ${100 - largo}`} strokeDashoffset={25 - acumulado}
            />
          );
          acumulado += largo;
          return trazo;
        })}
        <text x="21" y="21.5" textAnchor="middle" className="dona-total">{total}</text>
        <text x="21" y="26.5" textAnchor="middle" className="dona-sub">en total</text>
      </svg>
      <ul className="leyenda">
        {datos.map((d) => (
          <li key={d.etiqueta}>
            <span className="punto" style={{ background: d.color }} aria-hidden="true" />
            <span>{d.etiqueta}</span>
            <strong>{d.valor}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barras verticales: datos = [{ etiqueta, valor }]. */
export function Barras({ datos, titulo = 'Serie', color = 'var(--salmon)' }) {
  const ancho = 320;
  const alto = 150;
  const base = alto - 24;
  const maximo = Math.max(1, ...datos.map((d) => d.valor));
  const paso = ancho / Math.max(1, datos.length);
  const resumen = datos.map((d) => `${d.etiqueta}: ${d.valor}`).join(', ');
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className="barras" role="img" aria-label={`${titulo}. ${resumen}`}>
      <line x1="0" y1={base} x2={ancho} y2={base} stroke="var(--linea)" />
      {datos.map((d, i) => {
        const h = (d.valor / maximo) * (base - 18);
        const x = i * paso + paso * 0.2;
        const w = paso * 0.6;
        return (
          <g key={`${d.etiqueta}-${i}`}>
            <rect x={x} y={base - h} width={w} height={Math.max(h, d.valor > 0 ? 2 : 0)} rx="3" fill={color} />
            {d.valor > 0 && <text x={x + w / 2} y={base - h - 4} textAnchor="middle" className="barra-valor">{d.valor}</text>}
            <text x={x + w / 2} y={alto - 8} textAnchor="middle" className="barra-etiqueta">{d.etiqueta}</text>
          </g>
        );
      })}
    </svg>
  );
}
