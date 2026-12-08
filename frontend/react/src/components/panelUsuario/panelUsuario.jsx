import React, { useEffect, useMemo, useRef, useState } from 'react';
import styles from './PanelUsuario.module.css';
import { usePanelUsuario } from '../../hooks/usePanelUsuario';
import ModalCrearUsuario from '../crearUsuario/CrearUsuario';

const PERMISOS_PANEL_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    finanzas: false,
    gestionUsuarios: false,
    maxUsuarios: 1,
    eliminarSocios: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    finanzas: true,
    gestionUsuarios: true,
    maxUsuarios: 5,
    eliminarSocios: false,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    finanzas: true,
    gestionUsuarios: true,
    maxUsuarios: Infinity,
    eliminarSocios: true,
  },
};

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

const PanelUsuario = ({
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) => {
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

  const [modalAbierto, setModalAbierto] = useState(false);
  const [usuarioAEditar, setUsuarioAEditar] = useState(null);
  const [avisoPlan, setAvisoPlan] = useState(null);
  const dropdownRef = useRef(null);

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

  const handleSeleccionarVista = (vista, permitido, mensajeRestriccion) => {
    if (!permitido) {
      setAvisoPlan(mensajeRestriccion);
      if (menuAbierto) toggleMenu();
      return;
    }
    setAvisoPlan(null);
    cambiarVista(vista);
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

        {/* VISTA: FINANZAS */}
        {vistaActiva === 'finanzas' && esAdmin && funciones.finanzas && (
          <div className={styles.card}>
            <div className={styles.cardHeader}>
              <div>
                <h3>Resumen Financiero</h3>
                <p className={styles.cardSub}>
                  Estado contable consolidado de {nombreClub}
                </p>
              </div>
            </div>

            <div className={styles.statsGrid}>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Ingresos del período</span>
                <strong className={styles.green}>
                  ${Number(finanzas?.ingresos ?? finanzas?.totalIngresos ?? 0).toLocaleString('es-AR')}
                </strong>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Egresos del período</span>
                <strong className={styles.red}>
                  ${Number(finanzas?.egresos ?? finanzas?.totalEgresos ?? 0).toLocaleString('es-AR')}
                </strong>
              </div>
              <div className={styles.statBox}>
                <span className={styles.statLabel}>Balance neto</span>
                <strong className={styles.neutralStat}>
                  $
                  {Number(
                    finanzas?.balance ??
                      (Number(finanzas?.ingresos ?? 0) - Number(finanzas?.egresos ?? 0))
                  ).toLocaleString('es-AR')}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* VISTA: GESTIÓN DE PERSONAL */}
        {vistaActiva === 'usuarios' && esAdmin && funciones.gestionUsuarios && (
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
    </div>
  );
};

export default PanelUsuario;