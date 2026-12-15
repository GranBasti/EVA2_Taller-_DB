// Portal público: cualquier persona ve las ofertas vigentes, filtra y entra a postular.
import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { Buscador, DataState, Pagination, Vacio } from '../../components/ui.jsx';
import { useCarga, useRetraso } from '../../hooks/useCarga.js';
import { api } from '../../lib/api.js';
import { fechaCorta, plural, rangoSueldo } from '../../lib/format.js';
import { Link, useQuery } from '../../lib/router.jsx';

export function TarjetaOfertaPublica({ oferta }) {
  return (
    <article className="oferta-tarjeta">
      <span className="categoria-marca">{oferta.categoria}</span>
      <h3><Link to={`/portal/ofertas/${oferta.id}`}>{oferta.cargo}</Link></h3>
      <div className="meta">
        <span><Icon nombre="pin" tamano={15} />{oferta.ubicacion}</span>
        <span><Icon nombre="maletin" tamano={15} />{oferta.modalidad}</span>
        <span><Icon nombre="personas" tamano={15} />{plural(oferta.cupos, 'cupo', 'cupos')}</span>
      </div>
      <p className="resumen">{oferta.resumen}</p>
      <footer>
        <strong>{rangoSueldo(oferta.sueldoMin, oferta.sueldoMax)}</strong>
        {oferta.fechaCierre && <span className="texto-suave ms-auto">Cierra el {fechaCorta(oferta.fechaCierre)}</span>}
      </footer>
    </article>
  );
}

export default function Portal() {
  const [params, cambiar] = useQuery();
  const q = params.get('q') || '';
  const categoria = params.get('categoria') || '';
  const modalidad = params.get('modalidad') || '';
  const pagina = Number(params.get('pagina') || 1);
  const [texto, setTexto] = useState(q);
  const retrasado = useRetraso(texto);

  useEffect(() => { if (retrasado !== q) cambiar({ q: retrasado, pagina: undefined }); }, [retrasado]); // eslint-disable-line react-hooks/exhaustive-deps

  const { datos, error, cargando, recargar } = useCarga(
    () => api.get('/api/publico/ofertas', { q, categoria, modalidad, pagina, porPagina: 9 }),
    [q, categoria, modalidad, pagina],
  );

  const total = datos?.total;
  return (
    <>
      <section className="portada">
        <div className="portada-in">
        <h1>Trabaja en la cadena del salmón, de la planta al cliente.</h1>
        <p>
          {total === undefined ? 'Buscando ofertas vigentes…' : (
            <><span className="cantidad">{plural(total, 'oferta abierta', 'ofertas abiertas')}</span>{' '}
              {total ? 'ahora. Postula con tu currículum y una persona del equipo revisará tu candidatura.' : 'por ahora. Vuelve pronto: publicamos nuevas vacantes cada semana.'}</>
          )}
        </p>
        <div className="portada-buscador">
          <Buscador valor={texto} onCambiar={setTexto} placeholder="Busca por cargo, por ejemplo calidad o logística" etiqueta="Buscar ofertas" />
        </div>
        </div>
      </section>

      <div className="contenido-publico">
        <div className="barra-filtros">
          <div className="chips-filtro" role="group" aria-label="Categoría">
            <button type="button" aria-pressed={!categoria} onClick={() => cambiar({ categoria: undefined, pagina: undefined })}>Todas</button>
            {(datos?.categorias || []).map((c) => (
              <button key={c.categoria} type="button" aria-pressed={categoria === c.categoria} onClick={() => cambiar({ categoria: c.categoria, pagina: undefined })}>
                {c.categoria} ({c.total})
              </button>
            ))}
          </div>
          <select className="form-select ms-auto" aria-label="Modalidad" value={modalidad} onChange={(e) => cambiar({ modalidad: e.target.value, pagina: undefined })}>
            <option value="">Cualquier modalidad</option>
            <option value="presencial">Presencial</option>
            <option value="híbrida">Híbrida</option>
            <option value="remota">Remota</option>
          </select>
        </div>

        <DataState
          cargando={cargando}
          error={error}
          onReintentar={recargar}
          vacio={datos && datos.datos.length === 0 ? (
            <Vacio icono="buscar" titulo="No hay ofertas con esos filtros" texto="Prueba con otra palabra o quita algún filtro para ver más resultados." accion={<button type="button" className="btn btn-outline-primary" onClick={() => { setTexto(''); cambiar({ q: undefined, categoria: undefined, modalidad: undefined, pagina: undefined }); }}>Quitar filtros</button>} />
          ) : null}
        >
          {datos && (
            <>
              <div className="rejilla rejilla-3">{datos.datos.map((o) => <TarjetaOfertaPublica key={o.id} oferta={o} />)}</div>
              <Pagination pagina={datos.pagina} paginas={datos.paginas} onCambiar={(p) => cambiar({ pagina: p })} />
            </>
          )}
        </DataState>
      </div>
    </>
  );
}
