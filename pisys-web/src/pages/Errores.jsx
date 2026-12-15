import { Vacio } from '../components/ui.jsx';
import { Link } from '../lib/router.jsx';

export function NoEncontrada() {
  return (
    <div className="contenido-publico">
      <Vacio icono="buscar" titulo="No encontramos esta página" texto="La dirección puede estar mal escrita o la página ya no existe." accion={<Link to="/portal" className="btn btn-primary">Ver ofertas de trabajo</Link>} />
    </div>
  );
}

export function SinPermiso() {
  return (
    <Vacio icono="candado" titulo="No tienes acceso a esta sección" texto="Tu rol no incluye esta pantalla. Si la necesitas, pídele acceso a un administrador." accion={<Link to="/panel" className="btn btn-primary">Volver al panel</Link>} />
  );
}
