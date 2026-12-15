// Lista de candidatos. El formulario para agregar uno vive en su propia página (/candidatos/nuevo).
import { useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Avatar, Buscador, Confirmar, DataState, EncabezadoPagina, Pagination, Vacio } from '../components/ui.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useCarga, useRetraso } from '../hooks/useCarga.js';
import { api, mensajeDeError } from '../lib/api.js';
import { fechaCorta } from '../lib/format.js';
import { Link, useQuery } from '../lib/router.jsx';

export default function Candidatos() {
  const toast = useToast();
  const [params, cambiar] = useQuery();
  const q = params.get('q') || '';
  const origen = params.get('origen') || '';
  const pagina = Number(params.get('pagina') || 1);
  const [texto, setTexto] = useState(q);
  const retrasado = useRetraso(texto);
  const [aEliminar, setAEliminar] = useState(null);

  useEffect(() => { if (retrasado !== q) cambiar({ q: retrasado, pagina: undefined }); }, [retrasado]); // eslint-disable-line react-hooks/exhaustive-deps

  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/candidatos', { q, origen, pagina, porPagina: 10 }), [q, origen, pagina]);

  const eliminar = async () => {
    try { await api.del(`/api/candidatos/${aEliminar.id}`); toast.ok('Candidato eliminado.'); recargar(); } catch (err) { toast.error(mensajeDeError(err)); }
    setAEliminar(null);
  };

  return (
    <>
      <EncabezadoPagina
        titulo="Candidatos"
        subtitulo="Personas que postularon por el portal o que registraste tú. Cada una tiene su propia carpeta privada."
        acciones={<Link to="/candidatos/nuevo" className="btn btn-primary"><Icon nombre="mas" tamano={18} />Agregar candidato</Link>}
      />
      <div className="barra-filtros">
        <Buscador valor={texto} onCambiar={setTexto} placeholder="Buscar por nombre o correo" etiqueta="Buscar candidatos" />
        <select className="form-select" aria-label="Origen" value={origen} onChange={(e) => cambiar({ origen: e.target.value, pagina: undefined })}>
          <option value="">Cualquier origen</option>
          <option value="Postulación web">Postulación web</option>
          <option value="Ingreso interno">Ingreso interno</option>
        </select>
      </div>
      <DataState
        cargando={cargando}
        error={error}
        onReintentar={recargar}
        vacio={datos && datos.datos.length === 0 ? <Vacio icono="personas" titulo="No hay candidatos con estos filtros" texto="Agrega uno manualmente o espera nuevas postulaciones desde el portal." accion={<Link to="/candidatos/nuevo" className="btn btn-primary">Agregar candidato</Link>} /> : null}
      >
        {datos && (
          <>
            <div className="tabla-caja">
              <table className="table align-middle">
                <thead><tr><th>Candidato</th><th>Contacto</th><th>Origen</th><th>Registro</th><th>Postulaciones</th><th><span className="visually-hidden">Acciones</span></th></tr></thead>
                <tbody>
                  {datos.datos.map((c) => (
                    <tr key={c.id}>
                      <td><div className="d-flex align-items-center gap-2"><Avatar nombre={`${c.nombre} ${c.apellido}`} tamano={34} /><Link to={`/candidatos/${c.id}`}>{c.nombre} {c.apellido}</Link></div></td>
                      <td><div>{c.email}</div><div className="small texto-suave">{c.telefono}</div></td>
                      <td>{c.origen}</td>
                      <td>{fechaCorta(c.fechaRegistro)}</td>
                      <td>{c.postulaciones}</td>
                      <td className="celda-acciones">
                        <Link to={`/candidatos/${c.id}/editar`} className="btn-icono" aria-label={`Editar ${c.nombre} ${c.apellido}`}><Icon nombre="editar" tamano={18} /></Link>
                        <button type="button" className="btn-icono" aria-label={`Eliminar ${c.nombre} ${c.apellido}`} onClick={() => setAEliminar(c)}><Icon nombre="basura" tamano={18} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pagina={datos.pagina} paginas={datos.paginas} onCambiar={(p) => cambiar({ pagina: p })} />
          </>
        )}
      </DataState>
      {aEliminar && <Confirmar titulo="Eliminar candidato" mensaje={`Se eliminará a ${aEliminar.nombre} ${aEliminar.apellido}. Si ya tiene postulaciones, el sistema no lo permitirá.`} textoConfirmar="Eliminar candidato" peligro onConfirmar={eliminar} onCancelar={() => setAEliminar(null)} />}
    </>
  );
}
