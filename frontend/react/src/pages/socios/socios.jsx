import { useEffect, useMemo, useState } from 'react';
import { useSociosStore } from '../../store/useSociosStore';
import ListaSocios from '../../components/List/listaSocios';
import Navbar from '../../components/navBar/navBar';
import Buscador from '../../components/buscador/buscador';
import FiltrosLateral from '../../components/sideBar/sidebarFiltros';
import ModalNuevoSocio from '../../components/ModalNuevoSocio/ModalNuevoSocio';
import ModalDisciplinas from '../../components/ModalDisciplinas/ModalDisciplinas';
import ModalCrearProfesor from '../../components/ModalCrearProfesor/ModalCrearProfesor';
import useModalNuevoProfesor from '../../hooks/useModalNuevoProfesor';
import styles from './socios.module.css';
const PERMISOS_SOCIOS_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    gestionarPrecios: false,
    gestionarProfesores: false,
    eliminarSocios: false,
    maxSocios: 150,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    gestionarPrecios: true,
    gestionarProfesores: true,
    eliminarSocios: false,
    maxSocios: 600,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    gestionarPrecios: true,
    gestionarProfesores: true,
    eliminarSocios: true,
    maxSocios: Infinity,
  },
};

function obtenerClubGuardado() {
  try {
    const raw =
      localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function normalizarClavePlan(planRaw) {
  const clave = String(planRaw || 'AVANZADO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function resolverFuncionesSocios(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );
  const base =
    PERMISOS_SOCIOS_POR_PLAN[codigo] || PERMISOS_SOCIOS_POR_PLAN.AVANZADO;

  const custom =
    club.funciones_plan ||
    club.funcionesPlan ||
    club.features ||
    club.permisos_plan ||
    null;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    return {
      codigo,
      etiqueta: base.etiqueta,
      gestionarPrecios:
        set.has('editar_precios') ||
        set.has('disciplinas_precios') ||
        base.gestionarPrecios,
      gestionarProfesores:
        set.has('profesores') ||
        set.has('gestion_profesores') ||
        base.gestionarProfesores,
      eliminarSocios:
        set.has('eliminar_socio') ||
        set.has('socios_baja') ||
        base.eliminarSocios,
      maxSocios: base.maxSocios,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      gestionarPrecios:
        custom.gestionarPrecios ??
        custom.editarPrecios ??
        base.gestionarPrecios,
      gestionarProfesores:
        custom.gestionarProfesores ??
        custom.profesores ??
        base.gestionarProfesores,
      eliminarSocios:
        custom.eliminarSocio ??
        custom.eliminar_socio ??
        base.eliminarSocios,
      maxSocios:
        typeof custom.maxSocios === 'number'
          ? custom.maxSocios
          : typeof custom.max_socios === 'number'
          ? custom.max_socios
          : base.maxSocios,
    };
  }

  return {
    codigo,
    ...base,
  };
}

function verificarRolAdmin() {
  const token = localStorage.getItem('token');
  if (!token) return false;
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(window.atob(base64));
    const rol = String(payload.role || payload.rol || '')
      .toLowerCase()
      .trim();
    const sub = String(payload.sub || '')
      .toLowerCase()
      .trim();
    return rol === 'admin' || rol === 'administrador' || sub === 'administrador';
  } catch {
    return false;
  }
}

export default function Socios({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const [modalAltaAbierto, setModalAltaAbierto] = useState(false);
  const [modalDisciplinasAbierto, setModalDisciplinasAbierto] = useState(false);
  const [avisoPlan, setAvisoPlan] = useState(null);

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const funciones = useMemo(
    () => resolverFuncionesSocios(club, planProp),
    [club, planProp]
  );

  const {
    modalAbiertoProfesor,
    setModalAbiertoProfesor,
    disciplinas,
    guardarProfesor,
  } = useModalNuevoProfesor(club, funciones.codigo);

  const {
    socios,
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
    eliminarSocio,
  } = useSociosStore();

  const esAdmin = useMemo(() => verificarRolAdmin(), []);

  useEffect(() => {
    if (
      club?.slug &&
      typeof setFiltroClub === 'function' &&
      filtroClub === 'TODOS'
    ) {
      setFiltroClub(String(club.slug).toLowerCase());
    }
  }, [club?.slug, filtroClub, setFiltroClub]);

  const listaVisible = Array.isArray(sociosFiltrados) ? sociosFiltrados : [];
  const totalPadrón = Array.isArray(socios)
    ? socios.length
    : listaVisible.length;

  const cupoSociosAlcanzado =
    Number.isFinite(funciones.maxSocios) &&
    totalPadrón >= funciones.maxSocios;

  const handleAbrirPrecios = () => {
    if (!funciones.gestionarPrecios) {
      setAvisoPlan(
        `La gestión de precios por disciplina requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`
      );
      return;
    }
    setAvisoPlan(null);
    setModalDisciplinasAbierto(true);
  };

  const handleAbrirNuevoProfesor = () => {
    if (!funciones.gestionarProfesores) {
      setAvisoPlan(
        `El alta de profesores requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`
      );
      return;
    }
    setAvisoPlan(null);
    setModalAbiertoProfesor(true);
  };

  const handleAbrirNuevoSocio = () => {
    if (cupoSociosAlcanzado) {
      setAvisoPlan(
        `Alcanzaste el límite de ${funciones.maxSocios} socios incluidos en ${funciones.etiqueta}.`
      );
      return;
    }
    setAvisoPlan(null);
    setModalAltaAbierto(true);
  };

  const handleSocioCreado = () => {
    if (typeof fetchSocios === 'function') {
      fetchSocios();
    }
  };

  const handleGuardarProfesor = async (datos) => {
    const resultado = await guardarProfesor(datos);
    const exito =
      typeof resultado === 'boolean' ? resultado : Boolean(resultado?.exito);
    if (exito) {
      setModalAbiertoProfesor(false);
      if (typeof fetchSocios === 'function') {
        fetchSocios();
      }
    }
    return exito;
  };

  const handleEliminarSocioSeguro = async (id) => {
    if (!funciones.eliminarSocios) {
      setAvisoPlan(
        `La baja definitiva de socios requiere Plan Avanzado (actual: ${funciones.etiqueta}).`
      );
      return;
    }
    if (typeof eliminarSocio === 'function') {
      await eliminarSocio(id);
    }
  };

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#16a34a';
  const nombreClub = club.nombre || 'Institución';

  const estiloPagina = {
    '--soc-primary': colorPrimario,
    '--soc-secondary': colorSecundario,
    '--soc-accent': colorAcento,
  };

  return (
    <div className={styles.page} style={estiloPagina}>
      <Navbar
        club={club}
        plan={funciones.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <div className={styles.topToolbar}>
        <div className={styles.searchSlot}>
          <Buscador
            busqueda={busqueda}
            setBusqueda={setBusqueda}
            club={club}
            plan={funciones.codigo}
          />
          <span className={styles.contadorSocios}>
            {nombreClub} · {totalPadrón}
            {Number.isFinite(funciones.maxSocios)
              ? ` / ${funciones.maxSocios} socios`
              : ' socios'}
          </span>
        </div>

        <div className={styles.actionsGroup}>
          {esAdmin && (
            <button
              type="button"
              onClick={handleAbrirPrecios}
              className={`${styles.btnPrecios} ${
                !funciones.gestionarPrecios ? styles.btnLocked : ''
              }`}
              title={
                funciones.gestionarPrecios
                  ? 'Gestionar precios por disciplina'
                  : 'Disponible desde Plan Intermedio'
              }
            >
              Gestionar Precios
            </button>
          )}

          {esAdmin && (
            <button
              type="button"
              onClick={handleAbrirNuevoProfesor}
              className={`${styles.btnProfesor} ${
                !funciones.gestionarProfesores ? styles.btnLocked : ''
              }`}
              title={
                funciones.gestionarProfesores
                  ? 'Registrar nuevo profesor'
                  : 'Disponible desde Plan Intermedio'
              }
            >
              + Nuevo Profesor
            </button>
          )}

          <button
            type="button"
            onClick={handleAbrirNuevoSocio}
            className={`${styles.btnNuevoSocio} ${
              cupoSociosAlcanzado ? styles.btnLocked : ''
            }`}
          >
            + Nuevo Socio
          </button>
        </div>
      </div>

      {avisoPlan && (
        <div className={styles.avisoWrapper}>
          <div className={styles.avisoPlan} role="status">
            <span>{avisoPlan}</span>
            <div className={styles.avisoAcciones}>
              {typeof onSolicitarUpgrade === 'function' && (
                <button
                  type="button"
                  className={styles.btnUpgrade}
                  onClick={() => onSolicitarUpgrade(funciones.codigo, 'socios')}
                >
                  Mejorar plan
                </button>
              )}
              <button
                type="button"
                className={styles.btnCerrarAviso}
                onClick={() => setAvisoPlan(null)}
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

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
        club={club}
        plan={funciones.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <main className={styles.mainContent}>
        {cargando ? (
          <div className={styles.estadoBox}>Cargando socios...</div>
        ) : error ? (
          <div className={styles.errorBox} role="alert">
            Error: {error}
          </div>
        ) : (
          <ListaSocios
            socios={listaVisible}
            onEliminarSocio={handleEliminarSocioSeguro}
            club={club}
            plan={funciones.codigo}
            onSolicitarUpgrade={onSolicitarUpgrade}
          />
        )}
      </main>

      <ModalNuevoSocio
        isOpen={modalAltaAbierto}
        onClose={() => setModalAltaAbierto(false)}
        onSocioCreado={handleSocioCreado}
        club={club}
        plan={funciones.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <ModalDisciplinas
        isOpen={modalDisciplinasAbierto}
        onClose={() => setModalDisciplinasAbierto(false)}
        club={club}
        plan={funciones.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      {modalAbiertoProfesor && (
        <ModalCrearProfesor
          isOpen={modalAbiertoProfesor}
          disciplinas={disciplinas}
          onClose={() => setModalAbiertoProfesor(false)}
          onGuardar={handleGuardarProfesor}
          club={club}
          plan={funciones.codigo}
        />
      )}
    </div>
  );
}