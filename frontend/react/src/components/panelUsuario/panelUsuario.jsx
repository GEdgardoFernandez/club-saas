import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './PanelUsuario.module.css';
import { usePanelUsuario } from '../../hooks/usePanelUsuario';
import { useFinanzasStore } from '../../store/useFinanzasStore';
import { apiFetch } from '../../services/api';
import ModalCrearUsuario from '../crearUsuario/CrearUsuario';
import ModalDisciplinas from '../ModalDisciplinas/ModalDisciplinas';
import ModalCrearProfesor from '../ModalCrearProfesor/ModalCrearProfesor';
import useModalNuevoProfesor from '../../hooks/useModalNuevoProfesor';

const PERMISOS_PANEL_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    finanzas: false,
    gestionUsuarios: false,
    gestionDisciplinas: false,
    maxUsuarios: 1,
    eliminarSocios: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    finanzas: true,
    gestionUsuarios: true,
    gestionDisciplinas: true,
    maxUsuarios: 5,
    eliminarSocios: false,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    finanzas: true,
    gestionUsuarios: true,
    gestionDisciplinas: true,
    maxUsuarios: Infinity,
    eliminarSocios: true,
  },
};

function obtenerClubStorage() {
  if (typeof window === 'undefined') return {};
  try {
    const raw =
      window.localStorage.getItem('club_activo') ||
      window.localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function normalizarClavePlan(planRaw) {
  const clave = String(planRaw || 'BASICO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function resolverFuncionesPanel(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'BASICO'
  );
  const base = PERMISOS_PANEL_POR_PLAN[codigo] || PERMISOS_PANEL_POR_PLAN.BASICO;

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
      finanzas:
        set.has('finanzas') ||
        set.has('reportes_financieros') ||
        base.finanzas,
      gestionUsuarios:
        set.has('usuarios') ||
        set.has('gestion_personal') ||
        base.gestionUsuarios,
      gestionDisciplinas:
        set.has('disciplinas') ||
        set.has('multidisciplina') ||
        base.gestionDisciplinas,
      maxUsuarios: base.maxUsuarios,
      eliminarSocios:
        set.has('eliminar_socio') ||
        set.has('socios_baja') ||
        base.eliminarSocios,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      finanzas: custom.finanzas ?? base.finanzas,
      gestionUsuarios:
        custom.gestionUsuarios ??
        custom.gestion_personal ??
        base.gestionUsuarios,
      gestionDisciplinas:
        custom.gestionDisciplinas ??
        custom.disciplinas ??
        base.gestionDisciplinas,
      maxUsuarios:
        typeof custom.maxUsuarios === 'number'
          ? custom.maxUsuarios
          : typeof custom.max_usuarios === 'number'
          ? custom.max_usuarios
          : base.maxUsuarios,
      eliminarSocios:
        custom.eliminarSocio ??
        custom.eliminar_socio ??
        base.eliminarSocios,
    };
  }

  return {
    codigo,
    ...base,
  };
}

const MESES_NOMBRE = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const PanelUsuario = ({
  club: clubProp = null,
  plan = null,
  onSolicitarUpgrade,
}) => {
  const navigate = useNavigate();

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object' && Object.keys(clubProp).length > 0) {
      return clubProp;
    }
    return obtenerClubStorage();
  }, [clubProp]);

  const funciones = useMemo(() => resolverFuncionesPanel(club, plan), [club, plan]);

  const {
    nombreUsuario,
    rolUsuario,
    esAdmin,
    vistaActiva,
    menuAbierto,
    toggleMenu,
    cambiarVista,
    loading,
    errorPanel,
    listas,
    finanzas,
    cerrarSesion,
    toggleEstadoUsuario,
    handleEliminar,
    cargarDatosAdmin,
  } = usePanelUsuario({ club, plan: funciones.codigo });

  // Conectado al mismo store de Finanzas para que los números coincidan siempre
  const {
    datosActuales: datosFinanzasStore,
    mesSeleccionado,
    anioSeleccionado,
    cargando: cargandoFinanzasStore,
    refrescarTodo: refrescarFinanzasStore,
  } = useFinanzasStore({ club, plan: funciones.codigo });

  const {
    modalAbiertoProfesor,
    setModalAbiertoProfesor,
    disciplinas: disciplinasCatalogo,
    guardarProfesor,
  } = useModalNuevoProfesor(club, funciones.codigo);

  const [modalAbierto, setModalAbierto] = useState(false);
  const [modalDisciplinasAbierto, setModalDisciplinasAbierto] = useState(false);
  const [usuarioAEditar, setUsuarioAEditar] = useState(null);
  const [avisoPlan, setAvisoPlan] = useState(null);
  const dropdownRef = useRef(null);

  const [profesoresLista, setProfesoresLista] = useState([]);
  const [cargandoProfesores, setCargandoProfesores] = useState(false);
  const [profesorAEditar, setProfesorAEditar] = useState(null);
  const [guardandoProfesorEdicion, setGuardandoProfesorEdicion] = useState(false);

  const cargarProfesores = useCallback(async () => {
    if (!esAdmin || !funciones.gestionUsuarios) return;
    setCargandoProfesores(true);
    try {
      const data = await apiFetch('/profesores', { club });
      setProfesoresLista(Array.isArray(data) ? data : data?.profesores || []);
    } catch (err) {
      console.error('Error cargando profesores:', err);
    } finally {
      setCargandoProfesores(false);
    }
  }, [esAdmin, funciones.gestionUsuarios, club]);

  useEffect(() => {
    if (vistaActiva === 'usuarios' && esAdmin && funciones.gestionUsuarios) {
      cargarProfesores();
    }
    if (vistaActiva === 'finanzas' && esAdmin && funciones.finanzas) {
      refrescarFinanzasStore();
    }
  }, [
    vistaActiva,
    esAdmin,
    funciones.gestionUsuarios,
    funciones.finanzas,
    cargarProfesores,
    refrescarFinanzasStore,
  ]);

  useEffect(() => {
    if (!menuAbierto) return;

    const handleClickFuera = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        toggleMenu();
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        toggleMenu();
      }
    };

    document.addEventListener('mousedown', handleClickFuera);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickFuera);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuAbierto, toggleMenu]);

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || 'Panel Institucional';

  const estiloTema = {
    '--panel-primary': colorPrimario,
    '--panel-secondary': colorSecundario,
    '--panel-accent': colorAcento,
  };

  const usuariosLista = Array.isArray(listas?.usuarios) ? listas.usuarios : [];
  const usuariosActivosCount = usuariosLista.filter((u) => u.activo !== false).length;
  const sociosLista = Array.isArray(listas?.socios) ? listas.socios : [];

  const limiteUsuariosAlcanzado =
    Number.isFinite(funciones.maxUsuarios) &&
    usuariosActivosCount >= funciones.maxUsuarios;

  const inicialesUsuario = String(nombreUsuario || 'US')
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const obtenerEtiquetaDisciplinaProfesor = (prof) => {
    if (prof.disciplina) {
      if (typeof prof.disciplina === 'object') {
        return `${prof.disciplina.nombre || ''}${
          prof.disciplina.categoria ? ` — ${prof.disciplina.categoria}` : ''
        }`;
      }
      if (prof.categoria && !String(prof.disciplina).includes(prof.categoria)) {
        return `${prof.disciplina} — ${prof.categoria}`;
      }
      return prof.disciplina;
    }

    const lista = Array.isArray(disciplinasCatalogo) ? disciplinasCatalogo : [];
    const encontrada = lista.find(
      (d) => Number(d.id) === Number(prof.disciplina_id)
    );

    if (encontrada) {
      return `${encontrada.nombre}${
        encontrada.categoria ? ` — ${encontrada.categoria}` : ''
      }`;
    }

    return 'Sin asignar';
  };

  const handleSeleccionarVista = (vista, permitido, mensajeRestriccion) => {
    if (!permitido) {
      setAvisoPlan(mensajeRestriccion);
      if (menuAbierto) toggleMenu();
      return;
    }
    setAvisoPlan(null);
    cambiarVista(vista);
  };

  const handleAbrirModalDisciplinas = () => {
    if (menuAbierto) toggleMenu();
    if (!funciones.gestionDisciplinas) {
      setAvisoPlan(
        `La gestión de disciplinas y categorías requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`
      );
      return;
    }
    setAvisoPlan(null);
    setModalDisciplinasAbierto(true);
  };

  const handleAbrirCrearUsuario = () => {
    if (!funciones.gestionUsuarios) {
      setAvisoPlan(
        `La gestión de personal requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`
      );
      return;
    }
    if (limiteUsuariosAlcanzado) {
      setAvisoPlan(
        `Alcanzaste el límite de ${funciones.maxUsuarios} operadores activos en ${funciones.etiqueta}.`
      );
      return;
    }
    setAvisoPlan(null);
    setUsuarioAEditar(null);
    setModalAbierto(true);
  };

  const handleAbrirEditarUsuario = (user) => {
    setAvisoPlan(null);
    setUsuarioAEditar(user);
    setModalAbierto(true);
  };

  const usuarioGuardadoCallback = () => {
    setUsuarioAEditar(null);
    if (typeof cargarDatosAdmin === 'function') {
      cargarDatosAdmin('usuarios');
    }
  };

  const handleCrearProfesorDesdePanel = async (datos) => {
    const res = await guardarProfesor(datos);
    const exito = typeof res === 'boolean' ? res : Boolean(res?.exito);
    if (exito) {
      setModalAbiertoProfesor(false);
      await cargarProfesores();
    }
    return exito;
  };

  const handleGuardarEdicionProfesor = async (e) => {
    e.preventDefault();
    if (!profesorAEditar) return;

    setGuardandoProfesorEdicion(true);
    setAvisoPlan(null);
    try {
      await apiFetch(`/profesores/${profesorAEditar.id}`, {
        method: 'PUT',
        club,
        body: {
          nombre_apellido: profesorAEditar.nombre_apellido,
          dni: profesorAEditar.dni,
          numero_personal: profesorAEditar.numero_personal,
          disciplina_id: Number(profesorAEditar.disciplina_id),
        },
      });
      setProfesorAEditar(null);
      await cargarProfesores();
    } catch (err) {
      setAvisoPlan(err?.message || 'No se pudo actualizar el profesor.');
    } finally {
      setGuardandoProfesorEdicion(false);
    }
  };

  const handleToggleEstadoProfesor = async (prof) => {
    setAvisoPlan(null);
    try {
      if (prof.activo !== false) {
        await apiFetch(`/profesores/${prof.id}`, {
          method: 'DELETE',
          club,
        });
      } else {
        await apiFetch(`/profesores/${prof.id}`, {
          method: 'PUT',
          club,
          body: { activo: true },
        });
      }
      await cargarProfesores();
    } catch (err) {
      setAvisoPlan(err?.message || 'No se pudo cambiar el estado del profesor.');
    }
  };

  // Normalización de métricas financieras (idéntica a la página Finanzas)
  const fuenteFinanzas = datosFinanzasStore || finanzas || {};
  const ingresosPeriodo = Number(
    fuenteFinanzas.total_cobrado_mes ??
      fuenteFinanzas.ingresos_mes ??
      fuenteFinanzas.ingresos ??
      fuenteFinanzas.totalIngresos ??
      fuenteFinanzas.total_ingresos ??
      0
  );
  const egresosPeriodo = Number(
    fuenteFinanzas.total_egresos_mes ??
      fuenteFinanzas.egresos_mes ??
      fuenteFinanzas.egresos ??
      fuenteFinanzas.totalEgresos ??
      fuenteFinanzas.total_egresos ??
      0
  );
  const balanceNetoPeriodo = Number(
    fuenteFinanzas.balance_neto_mes ??
      fuenteFinanzas.balance_neto ??
      fuenteFinanzas.balance ??
      ingresosPeriodo - egresosPeriodo
  );
  const etiquetaPeriodo = `${MESES_NOMBRE[(mesSeleccionado || 1) - 1] || ''} ${anioSeleccionado || ''}`.trim();

  return (
    <div className={styles.layoutContainer} style={estiloTema}>
      <header className={styles.navbar}>
        <div className={styles.logoSection}>
          {logoClub ? (
            <img src={logoClub} alt="" className={styles.clubLogo} />
          ) : (
            <div className={styles.clubLogoFallback} aria-hidden="true">
              {nombreClub.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className={styles.brandInfo}>
            <h2>{nombreClub}</h2>
            <span className={styles.planPill}>{funciones.etiqueta}</span>
          </div>
        </div>

        <div className={styles.dropdownWrapper} ref={dropdownRef}>
          <button
            type="button"
            onClick={toggleMenu}
            className={styles.dropdownTrigger}
            aria-expanded={menuAbierto}
          >
            <div className={styles.avatarMini}>{inicialesUsuario}</div>
            <div className={styles.triggerInfo}>
              <span className={styles.usernameText}>{nombreUsuario}</span>
              <span className={styles.roleText}>{rolUsuario}</span>
            </div>
            <span className={styles.arrowIcon}>{menuAbierto ? '▲' : '▼'}</span>
          </button>

          {menuAbierto && (
            <div className={styles.menuDropdown}>
              <div className={styles.menuHeader}>
                <p>Conectado como:</p>
                <strong>{nombreUsuario}</strong>
              </div>

              <div className={styles.menuOptions}>
                {esAdmin && (
                  <>
                    <button
                      type="button"
                      className={!funciones.gestionDisciplinas ? styles.optionLocked : ''}
                      onClick={handleAbrirModalDisciplinas}
                    >
                      <span>Disciplinas y Categorías</span>
                      {!funciones.gestionDisciplinas && (
                        <span className={styles.lockTag}>Plan</span>
                      )}
                    </button>

                    <button
                      type="button"
                      className={`${
                        vistaActiva === 'finanzas' ? styles.optionActive : ''
                      } ${!funciones.finanzas ? styles.optionLocked : ''}`}
                      onClick={() =>
                        handleSeleccionarVista(
                          'finanzas',
                          funciones.finanzas,
                          `El módulo de Finanzas requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`
                        )
                      }
                    >
                      <span>Finanzas del Club</span>
                      {!funciones.finanzas && (
                        <span className={styles.lockTag}>Plan</span>
                      )}
                    </button>

                    <button
                      type="button"
                      className={`${
                        vistaActiva === 'usuarios' ? styles.optionActive : ''
                      } ${!funciones.gestionUsuarios ? styles.optionLocked : ''}`}
                      onClick={() =>
                        handleSeleccionarVista(
                          'usuarios',
                          funciones.gestionUsuarios,
                          `La gestión de personal requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`
                        )
                      }
                    >
                      <span>Gestionar Personal</span>
                      {!funciones.gestionUsuarios && (
                        <span className={styles.lockTag}>Plan</span>
                      )}
                    </button>

                    <button
                      type="button"
                      className={vistaActiva === 'socios' ? styles.optionActive : ''}
                      onClick={() => handleSeleccionarVista('socios', true, null)}
                    >
                      <span>Control de Socios</span>
                    </button>
                  </>
                )}
              </div>

              <div className={styles.menuFooter}>
                <button
                  type="button"
                  onClick={cerrarSesion}
                  className={styles.btnLogout}
                >
                  Cerrar Sesión
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className={styles.mainContent}>
        {loading && <div className={styles.loader}>Actualizando datos...</div>}

        {(avisoPlan || errorPanel) && (
          <div className={styles.avisoPlan} role="status">
            <span>{errorPanel || avisoPlan}</span>
            <div className={styles.avisoAcciones}>
              {avisoPlan && typeof onSolicitarUpgrade === 'function' && (
                <button
                  type="button"
                  className={styles.btnUpgrade}
                  onClick={() => onSolicitarUpgrade(funciones.codigo)}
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
        )}

        {/* VISTA: FINANZAS (SIMPLIFICADA DEL MES EN CURSO) */}
        {vistaActiva === 'finanzas' && esAdmin && funciones.finanzas && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h3>Resumen Financiero — {etiquetaPeriodo}</h3>
                <p className={styles.cardSub}>
                  Estado contable consolidado de {nombreClub}
                  {cargandoFinanzasStore ? ' · Actualizando...' : ''}
                </p>
              </div>
              <button
                type="button"
                className={styles.btnCreate}
                onClick={() => navigate('/finanzas')}
              >
                Ver detalle completo
              </button>
            </div>

            <div className={styles.statsGrid}>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Ingreso del período (mes)</span>
                <strong className={styles.green}>
                  ${ingresosPeriodo.toLocaleString('es-AR')}
                </strong>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Egreso del período (mes)</span>
                <strong className={styles.red}>
                  ${egresosPeriodo.toLocaleString('es-AR')}
                </strong>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Balance neto</span>
                <strong className={styles.neutralStat}>
                  ${balanceNetoPeriodo.toLocaleString('es-AR')}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* VISTA: GESTIÓN DE PERSONAL (RECEPCIÓN + PROFESORES SEPARADOS) */}
        {vistaActiva === 'usuarios' && esAdmin && funciones.gestionUsuarios && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h3>Gestión de Personal de Recepción</h3>
                  <p className={styles.cardSub}>
                    Operadores activos: {usuariosActivosCount}
                    {Number.isFinite(funciones.maxUsuarios)
                      ? ` / ${funciones.maxUsuarios} permitidos en ${funciones.etiqueta}`
                      : ' (ilimitados)'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAbrirCrearUsuario}
                  className={styles.btnCreate}
                  disabled={limiteUsuariosAlcanzado}
                >
                  + Registrar Nuevo Personal
                </button>
              </div>

              <ul className={styles.list}>
                {usuariosLista.map((user) => {
                  const estaActivo = user.activo !== false;
                  return (
                    <li key={user.id} style={{ opacity: estaActivo ? 1 : 0.65 }}>
                      <span>
                        <strong>{user.nombre}</strong> ({user.email}) — Rol:{' '}
                        {user.rol || 'RECEPCIONISTA'} ·{' '}
                        <em>{estaActivo ? 'Activo' : 'Suspendido'}</em>
                      </span>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={() => handleAbrirEditarUsuario(user)}
                          className={styles.btnCreate}
                        >
                          Editar
                        </button>
                        {estaActivo ? (
                          <button
                            type="button"
                            onClick={() => handleEliminar('usuarios', user.id)}
                            className={styles.btnDelete}
                          >
                            Suspender
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => toggleEstadoUsuario(user)}
                            className={styles.btnCreate}
                            disabled={limiteUsuariosAlcanzado}
                          >
                            Reactivar
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
                {usuariosLista.length === 0 && (
                  <p className={styles.emptyText}>No hay usuarios registrados.</p>
                )}
              </ul>
            </div>

            <div className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h3>Gestión de Profesores</h3>
                  <p className={styles.cardSub}>
                    Profesores activos: {profesoresLista.filter((p) => p.activo !== false).length} · No ocupan cupo de recepción
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalAbiertoProfesor(true)}
                  className={styles.btnCreate}
                >
                  + Nuevo Profesor
                </button>
              </div>

              {cargandoProfesores ? (
                <p className={styles.emptyText}>Cargando profesores...</p>
              ) : (
                <ul className={styles.list}>
                  {profesoresLista.map((prof) => {
                    const estaActivo = prof.activo !== false;
                    return (
                      <li key={prof.id} style={{ opacity: estaActivo ? 1 : 0.65 }}>
                        <span>
                          <strong>{prof.nombre_apellido}</strong> · Legajo:{' '}
                          {prof.numero_personal} · DNI: {prof.dni} — Disciplina:{' '}
                          <strong>{obtenerEtiquetaDisciplinaProfesor(prof)}</strong> ·{' '}
                          <em>{estaActivo ? 'Activo' : 'Inactivo'}</em>
                        </span>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => setProfesorAEditar({ ...prof })}
                            className={styles.btnCreate}
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleEstadoProfesor(prof)}
                            className={estaActivo ? styles.btnDelete : styles.btnCreate}
                          >
                            {estaActivo ? 'Eliminar' : 'Reactivar'}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                  {profesoresLista.length === 0 && (
                    <p className={styles.emptyText}>
                      No hay profesores registrados en este club.
                    </p>
                  )}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* VISTA: CONTROL DE SOCIOS */}
        {vistaActiva === 'socios' && esAdmin && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h3>Control y Auditoría de Socios</h3>
                <p className={styles.cardSub}>
                  {funciones.eliminarSocios
                    ? 'Administración y depuración del padrón de socios'
                    : `Consulta de padrón (la baja definitiva requiere Plan Avanzado; actual: ${funciones.etiqueta})`}
                </p>
              </div>
            </div>

            <div className={styles.tableWrapper}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Nº Socio</th>
                    <th>Nombre completo</th>
                    <th>DNI</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {sociosLista.map((socio) => (
                    <tr key={socio.id}>
                      <td>
                        <strong>{socio.numero_socio || '—'}</strong>
                      </td>
                      <td>{socio.nombre_apellido}</td>
                      <td>{socio.dni}</td>
                      <td>
                        <button
                          type="button"
                          onClick={() => handleEliminar('socios', socio.id)}
                          className={styles.btnDelete}
                          disabled={!funciones.eliminarSocios}
                          title={
                            funciones.eliminarSocios
                              ? 'Dar de baja al socio'
                              : 'Disponible en Plan Avanzado'
                          }
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                  {sociosLista.length === 0 && (
                    <tr>
                      <td colSpan={4} className={styles.emptyCell}>
                        No hay socios registrados para auditar.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      <ModalCrearUsuario
        isOpen={modalAbierto}
        onClose={() => {
          setModalAbierto(false);
          setUsuarioAEditar(null);
        }}
        onUsuarioCreado={usuarioGuardadoCallback}
        club={club}
        plan={funciones.codigo}
        usuarioAEditar={usuarioAEditar}
      />

      {modalAbiertoProfesor && (
        <ModalCrearProfesor
          isOpen={modalAbiertoProfesor}
          disciplinas={disciplinasCatalogo}
          onClose={() => setModalAbiertoProfesor(false)}
          onGuardar={handleCrearProfesorDesdePanel}
          club={club}
          plan={funciones.codigo}
        />
      )}

      {/* MODAL RÁPIDO PARA EDITAR PROFESOR */}
      {profesorAEditar && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 1200,
          }}
          onClick={() => !guardandoProfesorEdicion && setProfesorAEditar(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              padding: '24px',
              width: '100%',
              maxWidth: '460px',
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: '0 0 16px', color: '#0f172a' }}>Editar Profesor</h3>
            <form
              onSubmit={handleGuardarEdicionProfesor}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '4px' }}>
                  Nombre y Apellido
                </label>
                <input
                  type="text"
                  required
                  value={profesorAEditar.nombre_apellido || ''}
                  onChange={(e) =>
                    setProfesorAEditar((prev) => ({ ...prev, nombre_apellido: e.target.value }))
                  }
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '4px' }}>
                    DNI
                  </label>
                  <input
                    type="text"
                    required
                    value={profesorAEditar.dni || ''}
                    onChange={(e) =>
                      setProfesorAEditar((prev) => ({ ...prev, dni: e.target.value }))
                    }
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '4px' }}>
                    N° Personal / Legajo
                  </label>
                  <input
                    type="text"
                    required
                    value={profesorAEditar.numero_personal || ''}
                    onChange={(e) =>
                      setProfesorAEditar((prev) => ({ ...prev, numero_personal: e.target.value }))
                    }
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '4px' }}>
                  Disciplina / Categoría
                </label>
                <select
                  required
                  value={profesorAEditar.disciplina_id || ''}
                  onChange={(e) =>
                    setProfesorAEditar((prev) => ({ ...prev, disciplina_id: e.target.value }))
                  }
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}
                >
                  <option value="">-- Seleccionar Disciplina --</option>
                  {(Array.isArray(disciplinasCatalogo) ? disciplinasCatalogo : []).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                      {d.categoria ? ` — ${d.categoria}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '8px' }}>
                <button
                  type="button"
                  onClick={() => setProfesorAEditar(null)}
                  disabled={guardandoProfesorEdicion}
                  style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={styles.btnCreate}
                  disabled={guardandoProfesorEdicion}
                >
                  {guardandoProfesorEdicion ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ModalDisciplinas
        isOpen={modalDisciplinasAbierto}
        onClose={() => setModalDisciplinasAbierto(false)}
        club={club}
        plan={funciones.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />
    </div>
  );
};

export default PanelUsuario;