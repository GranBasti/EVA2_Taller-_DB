import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import Calendario from '../Calendario.jsx';
import { Barras, Dona } from '../Graficos.jsx';

describe('gráficos', () => {
  it('Dona describe los datos para lectores de pantalla', () => {
    render(<Dona titulo="Estados" datos={[{ etiqueta: 'Nuevas', valor: 3, color: '#f00' }, { etiqueta: 'Cerradas', valor: 0, color: '#0f0' }]} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Estados. Nuevas: 3, Cerradas: 0');
    expect(screen.getByText('Nuevas')).toBeInTheDocument();
  });
  it('Dona sin datos no falla', () => {
    render(<Dona datos={[{ etiqueta: 'A', valor: 0, color: '#000' }]} />);
    expect(screen.getByRole('img')).toBeInTheDocument();
  });
  it('Barras muestra valores y etiquetas', () => {
    render(<Barras titulo="Por mes" datos={[{ etiqueta: 'oct', valor: 2 }, { etiqueta: 'nov', valor: 0 }]} />);
    expect(screen.getByRole('img')).toHaveAttribute('aria-label', 'Por mes. oct: 2, nov: 0');
    expect(screen.getByText('oct')).toBeInTheDocument();
  });
});

describe('Calendario', () => {
  const grupos = { '2026-12-03': [{ id: 1, fecha: '2026-12-03', hora: '10:00' }] };
  it('muestra el mes y marca los días con entrevistas', () => {
    render(<Calendario anio={2026} mes={11} grupos={grupos} seleccion="2026-12-03" onSeleccion={() => {}} onMes={() => {}} />);
    expect(screen.getByRole('heading', { name: 'diciembre 2026' })).toBeInTheDocument();
    const dia = screen.getByLabelText('jueves 3 de diciembre, 1 entrevista');
    expect(dia).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('viernes 4 de diciembre, sin entrevistas')).toBeInTheDocument();
  });
  it('permite elegir día y cambiar de mes', () => {
    const sel = vi.fn(); const mes = vi.fn();
    render(<Calendario anio={2026} mes={11} grupos={{}} seleccion="" onSeleccion={sel} onMes={mes} />);
    fireEvent.click(screen.getByLabelText(/^viernes 4 de diciembre/));
    expect(sel).toHaveBeenCalledWith('2026-12-04');
    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    expect(mes).toHaveBeenLastCalledWith({ anio: 2027, mes: 0 });
    fireEvent.click(screen.getByLabelText('Mes anterior'));
    expect(mes).toHaveBeenLastCalledWith({ anio: 2026, mes: 10 });
    fireEvent.click(screen.getByText('Hoy'));
    expect(sel).toHaveBeenCalledTimes(2);
  });
});
