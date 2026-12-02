import { useFinanzasStore } from '../../store/useFinanzasStore';
import PanelFinanzas from '../../components/finanzas/PanelFinanzas';
import Navbar from '../../components/navBar/navBar';

export default function Finanzas() {
  const {
    datosActuales,
    clubSeleccionado, setClubSeleccionado,
    mesSeleccionado, setMesSeleccionado,
    anioSeleccionado, setAnioSeleccionado,
    cargando, error,
    // 🌟 NUEVO
    detalle,
    cargandoDetalle,
    errorDetalle
  } = useFinanzasStore();

  if (cargando) return <div>Cargando finanzas...</div>;
  if (error) return <div>Error: {error}</div>;

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh' }}>
      <Navbar />
      <div style={{ padding: '30px 40px' }}>
        <h2 style={{ color: '#1f2937', marginBottom: '24px' }}>Finanzas</h2>
        <PanelFinanzas
          datos={datosActuales}
          clubSeleccionado={clubSeleccionado}
          setClubSeleccionado={setClubSeleccionado}
          mesSeleccionado={mesSeleccionado}
          setMesSeleccionado={setMesSeleccionado}
          anioSeleccionado={anioSeleccionado}
          setAnioSeleccionado={setAnioSeleccionado}
          detalle={detalle}
          cargandoDetalle={cargandoDetalle}
          errorDetalle={errorDetalle}
        />
      </div>
    </div>
  );
}