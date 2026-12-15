import Icon from '../components/Icon.jsx';
import { Barras, Dona } from '../components/Graficos.jsx';
import { DataState, EncabezadoPagina, Vacio } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useCarga } from '../hooks/useCarga.js';
import { api } from '../lib/api.js';
import { fechaCorta } from '../lib/format.js';
import { esAnalista, esEvaluador, puedeEntrar, rutaInterna } from '../lib/permisos.js';
import { Link } from '../lib/router.jsx';

const COLORES_ESTADO = { Postulado: '#7fa6b8', 'En Revisión': '#e0a63a', Aprobado: '#2e7d62', Rechazado: '#b3362b' };

function Contador({ icono, cifra, texto, a, destacada }) {
  const cuerpo = (
    <>
      <span className="contador-icono"><Icon nombre={icono} tamano={22} /></span>
      <span>
        <span className="contador-cifra">{cifra}</span>
        <span className="contador-texto d-block">{texto}</span>
      </span>
    </>
  );
  return a ? <Link to={a} className={`contador-tarjeta ${destacada ? 'destacada' : ''}`}>{cuerpo}</Link> : <div className={`contador-tarjeta ${destacada ? 'destacada' : ''}`}>{cuerpo}</div>;
}

export default function Dashboard() {
  const { usuario } = useAuth();
  const { datos, error, cargando, recargar } = useCarga(() => api.get('/api/dashboard'), []);

  return (
    <>
      <EncabezadoPagina titulo={`Hola, ${usuario.nombre}`} subtitulo="Esto es lo que necesita tu atención hoy." />
      <DataState cargando={cargando} error={error} onReintentar={recargar}>
        {datos && <Contenido datos={datos} usuario={usuario} />}
      </DataState>
    </>
  );
}

function Contenido({ datos, usuario }) {
  const c = datos.contadores;
  const analista = esAnalista(usuario);
  const estados = Object.entries(datos.postulacionesPorEstado || {}).map(([etiqueta, valor]) => ({ etiqueta, valor, color: COLORES_ESTADO[etiqueta] || '#7fa6b8' }));
  const semanas = (datos.postulacionesPorSemana || []).map((s) => ({ etiqueta: s.desde.slice(8) + '/' + s.desde.slice(5, 7), valor: s.total }));
  const enProceso = c.solicitudes?.['En proceso'] ?? 0;

  return (
    <>
      <div className="contadores">
        <Contador icono="bandeja" cifra={c.postulaciones} texto="Postulaciones" a="/postulaciones" destacada />
        <Contador icono="calendario" cifra={c.entrevistasProximas} texto="Entrevistas próximas" a="/entrevistas" />
        {analista && <Contador icono="maletin" cifra={c.ofertasPublicadas} texto={`Ofertas publicadas · ${c.ofertasBorrador} en borrador`} a="/ofertas" />}
        {analista && <Contador icono="personas" cifra={c.candidatos} texto="Candidatos registrados" a="/candidatos" />}
        <Contador icono="portapapeles" cifra={enProceso} texto="Solicitudes en proceso" a="/solicitudes" />
        <Contador icono="visto" cifra={c.evaluacionesPendientes} texto="Evaluaciones pendientes" a="/evaluaciones" />
        {analista && <Contador icono="matraz" cifra={c.pruebasPendientes} texto="Pruebas sin responder" a="/pruebas" />}
      </div>

      <div className="rejilla rejilla-2 mb-3">
        <section className="tarjeta">
          <h2>Postulaciones por estado</h2>
          <Dona datos={estados} titulo="Postulaciones por estado" />
        </section>
        <section className="tarjeta">
          <h2>Postulaciones por semana</h2>
          <Barras datos={semanas} titulo="Postulaciones por semana" />
        </section>
      </div>

      <div className="rejilla rejilla-2">
        <section className="tarjeta">
          <h2>Alertas</h2>
          {datos.alertas.length === 0 ? (
            <p className="texto-suave mb-0">Sin alertas por ahora. Nada vence ni espera revisión.</p>
          ) : (
            <ul className="alertas-lista">
              {datos.alertas.map((a, i) => {
                const ruta = rutaInterna(a.enlace);
                return (
                  <li key={`${a.tipo}-${i}`} className={`alerta-item ${a.nivel === 'info' ? 'info' : ''}`}>
                    <Icon nombre={a.nivel === 'info' ? 'info' : 'alerta'} tamano={18} />
                    <span>{a.mensaje}</span>
                    {ruta && puedeEntrar(usuario.rol, ruta) && <Link to={ruta}>Abrir</Link>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <section className="tarjeta">
          <h2>Próximas entrevistas</h2>
          {datos.proximasEntrevistas.length === 0 ? (
            <Vacio icono="calendario" titulo="No hay entrevistas próximas" texto={esEvaluador(usuario) ? 'Cuando te asignen una, aparecerá aquí.' : 'Agenda una desde la sección Entrevistas.'} />
          ) : (
            <ul className="agenda-dia">
              {datos.proximasEntrevistas.map((e) => (
                <li key={e.id} className="agenda-item">
                  <span className="hora">{e.hora}</span>
                  <div>
                    <h3>{fechaCorta(e.fecha)}</h3>
                    <p>{e.modalidad === 'virtual' ? 'Virtual' : 'Presencial'} · Postulación #{e.idPostulacion}</p>
                  </div>
                  <Link to={`/postulaciones/${e.idPostulacion}`} className="btn btn-sm btn-outline-primary">Ver</Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
