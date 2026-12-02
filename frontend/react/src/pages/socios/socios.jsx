import { useState } from 'react';
import { useSociosStore } from '../../store/useSociosStore';
import ListaSocios from '../../components/List/listaSocios';
import Navbar from '../../components/navBar/navBar';
import Buscador from '../../components/buscador/buscador';
import FiltrosLateral from '../../components/sideBar/sidebarFiltros';
import ModalNuevoSocio from '../../components/ModalNuevoSocio/ModalNuevoSocio';
import ModalDisciplinas from '../../components/ModalDisciplinas/ModalDisciplinas';
import ModalCrearProfesor from '../../components/ModalCrearProfesor/ModalCrearProfesor';
import useModalNuevoProfesor from '../../hooks/useModalNuevoProfesor';

export default function Socios() {
  const [modalAltaAbierto, setModalAltaAbierto] = useState(false);
  const [modalDisciplinasAbierto, setModalDisciplinasAbierto] = useState(false);
  
  const { modalAbiertoProfesor, setModalAbiertoProfesor, disciplinas, guardarProfesor } = useModalNuevoProfesor();

  const {
    sociosFiltrados,
    cargando,
    error,
    busqueda,
    setBusqueda,
    filtroEstado,
    setFiltroEstado,
    filtroClub,
    setFiltroClub,
    filtroDisciplina,
    setFiltroDisciplina,
    clubesDisponibles,
    disciplinasDisponibles,
    ordenarAZ,
    setOrdenarAZ,
    fetchSocios,
    eliminarSocio
  } = useSociosStore();

  // ── Detectamos si es admin ──────────────────
  const token = localStorage.getItem('token');
  let esAdmin = false;
  if (token) {
    try {
      const payload = JSON.parse(window.atob(token.split('.')[1]));
      esAdmin = payload.role === 'admin' || payload.rol === 'admin';
    } catch {}
  }

  const handleSocioCreado = () => {
    if (typeof fetchSocios === 'function') fetchSocios();
    else window.location.reload();
  };

  const handleGuardarProfesor = async (datos) => {
    const exito = await guardarProfesor(datos);
    if (exito) {
      window.location.reload();
    }
    return exito;
  };

  if (cargando) return <div>Cargando socios...</div>;
  if (error) return <div>Error: {error}</div>;

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh' }}>
      <Navbar />

      {/* Barra superior */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 40px', backgroundColor: '#fff', borderBottom: '1px solid #e5e7eb' }}>
        <Buscador busqueda={busqueda} setBusqueda={setBusqueda} />
        <div style={{ display: 'flex', gap: '12px' }}>
          {esAdmin && (
            <button
              onClick={() => setModalDisciplinasAbierto(true)}
              style={{ backgroundColor: '#2e4057', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              💰 Gestionar Precios
            </button>
          )}
          {esAdmin && (
            <button
              onClick={() => setModalAbiertoProfesor(true)}
              style={{ backgroundColor: '#185FA5', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
            >
              ➕ Nuevo Profesor
            </button>
          )}
          <button
            onClick={() => setModalAltaAbierto(true)}
            style={{ backgroundColor: '#16a34a', color: '#fff', border: 'none', padding: '10px 16px', borderRadius: '8px', fontWeight: 'bold', cursor: 'pointer' }}
          >
            ➕ Nuevo Socio
          </button>
        </div>
      </div>

      {/* ── Barra de filtros (arriba de la lista, no sidebar) ── */}
      <FiltrosLateral
        filtroEstado={filtroEstado}
        setFiltroEstado={setFiltroEstado}
        filtroClub={filtroClub}
        setFiltroClub={setFiltroClub}
        filtroDisciplina={filtroDisciplina}
        setFiltroDisciplina={setFiltroDisciplina}
        clubesDisponibles={clubesDisponibles}
        disciplinasDisponibles={disciplinasDisponibles}
        ordenarAZ={ordenarAZ}
        setOrdenarAZ={setOrdenarAZ}
      />

      {/* ── Contenido: la tabla ocupa todo el ancho ── */}
      <main style={{ padding: '20px 40px 40px' }}>
        <ListaSocios socios={sociosFiltrados} onEliminarSocio={eliminarSocio} />
      </main>

      <ModalNuevoSocio
        isOpen={modalAltaAbierto}
        onClose={() => setModalAltaAbierto(false)}
        onSocioCreado={handleSocioCreado}
      />
      <ModalDisciplinas
        isOpen={modalDisciplinasAbierto}
        onClose={() => setModalDisciplinasAbierto(false)}
      />
      {modalAbiertoProfesor && (
        <ModalCrearProfesor
          disciplinas={disciplinas}
          onClose={() => setModalAbiertoProfesor(false)}
          onGuardar={handleGuardarProfesor}
        />
      )}
    </div>
  );
}