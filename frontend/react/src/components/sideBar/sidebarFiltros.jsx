import { useEffect, useMemo, useState } from 'react';
import styles from './sidebarFiltros.module.css';

const PERMISOS_FILTROS_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    filtroClub: true,
    filtroDisciplina: false,
    ordenarAZ: true,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    filtroClub: true,
    filtroDisciplina: true,
    ordenarAZ: true,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    filtroClub: true,
    filtroDisciplina: true,
    ordenarAZ: true,
  },
};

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

function resolverFuncionesFiltros(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );
  const base = PERMISOS_FILTROS_POR_PLAN[codigo] || PERMISOS_FILTROS_POR_PLAN.AVANZADO;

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
      filtroClub: true,
      filtroDisciplina:
        set.has('disciplinas') ||
        set.has('multidisciplina') ||
        set.has('filtro_disciplina') ||
        base.filtroDisciplina,
      ordenarAZ: true,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      filtroClub: true,
      filtroDisciplina:
        custom.filtroDisciplina ??
        custom.filtro_disciplina ??
        custom.disciplinas ??
        base.filtroDisciplina,
      ordenarAZ: true,
    };
  }

  return {
    codigo,
    ...base,
  };
}

function normalizarClub(valorClub, clubActivo = {}) {
  if (!valorClub) return '';
  const texto =
    typeof valorClub === 'object'
      ? valorClub.slug || valorClub.nombre || ''
      : String(valorClub);
  const limpio = texto.trim().toLowerCase();
  if (!limpio) return '';
  if (clubActivo?.slug && limpio === String(clubActivo.slug).trim().toLowerCase()) {
    return String(clubActivo.slug).trim().toLowerCase();
  }
  return limpio;
}

function formatearClub(slugClub, clubActivo = {}) {
  if (!slugClub) return '';
  if (
    clubActivo?.slug &&
    String(clubActivo.slug).trim().toLowerCase() === slugClub &&
    clubActivo?.nombre
  ) {
    return clubActivo.nombre;
  }
  return slugClub
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letra) => letra.toUpperCase());
}

export function normalizarDisciplina(disciplina) {
  if (!disciplina) return null;
  const sinAcentos = String(disciplina)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (sinAcentos === 'voley') return 'Vóley';
  if (sinAcentos === 'gimnasio') return 'Gimnasio';
  if (sinAcentos === 'newcom') return 'Newcom';
  if (sinAcentos === 'ninguno' || sinAcentos === '') return null;
  return String(disciplina).trim();
}

function Chip({ activo, disabled = false, onClick, children }) {
  return (
    <button
      type="button"
      disabled={disabled}
      className={`${styles.chip} ${activo ? styles.chipActivo : ''} ${
        disabled ? styles.chipDisabled : ''
      }`}
      onClick={onClick}
    >
      {activo && <span className={styles.check}>✓</span>}
      {children}
    </button>
  );
}

export default function FiltrosLateral({
  filtroEstado,
  setFiltroEstado,
  filtroClub,
  setFiltroClub,
  filtroDisciplina,
  setFiltroDisciplina,
  clubesDisponibles = [],
  disciplinasDisponibles = [],
  ordenarAZ,
  setOrdenarAZ,
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) {
  const [panelAbierto, setPanelAbierto] = useState(false);

  const funciones = useMemo(
    () => resolverFuncionesFiltros(club, plan),
    [club, plan]
  );

  useEffect(() => {
    if (!funciones.filtroDisciplina && filtroDisciplina !== 'TODOS') {
      setFiltroDisciplina('TODOS');
    }
  }, [funciones.filtroDisciplina, filtroDisciplina, setFiltroDisciplina]);

  useEffect(() => {
    if (!panelAbierto) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setPanelAbierto(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panelAbierto]);

  const clubesNormalizados = useMemo(
    () =>
      Array.from(
        new Set(
          (Array.isArray(clubesDisponibles) ? clubesDisponibles : [])
            .map((c) => normalizarClub(c, club))
            .filter(Boolean)
        )
      ),
    [clubesDisponibles, club]
  );

  const disciplinasNormalizadas = useMemo(
    () =>
      Array.from(
        new Set(
          (Array.isArray(disciplinasDisponibles) ? disciplinasDisponibles : [])
            .map((d) => normalizarDisciplina(d))
            .filter(Boolean)
        )
      ),
    [disciplinasDisponibles]
  );

  const filtrosActivos =
    (filtroEstado !== 'TODOS' ? 1 : 0) +
    (filtroClub !== 'TODOS' ? 1 : 0) +
    (funciones.filtroDisciplina && filtroDisciplina !== 'TODOS' ? 1 : 0) +
    (ordenarAZ ? 1 : 0);

  const borrarTodo = () => {
    setFiltroEstado('TODOS');
    setFiltroClub('TODOS');
    setFiltroDisciplina('TODOS');
    setOrdenarAZ(false);
  };

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0d9488';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || '';

  const estiloTema = {
    '--filtros-primary': colorPrimario,
    '--filtros-secondary': colorSecundario,
    '--filtros-accent': colorAcento,
  };

  return (
    <div className={styles.wrapper} style={estiloTema}>
      <div className={styles.barra}>
        <button
          type="button"
          className={styles.btnAbrir}
          onClick={() => setPanelAbierto(true)}
          aria-expanded={panelAbierto}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            aria-hidden="true"
          >
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="18" x2="20" y2="18" />
            <circle cx="9" cy="6" r="2" fill="currentColor" />
            <circle cx="15" cy="12" r="2" fill="currentColor" />
            <circle cx="9" cy="18" r="2" fill="currentColor" />
          </svg>
          <span>Filtrar y ordenar</span>
          {filtrosActivos > 0 && (
            <span className={styles.badge}>{filtrosActivos}</span>
          )}
        </button>
      </div>

      {panelAbierto && (
        <div
          className={styles.overlay}
          onClick={() => setPanelAbierto(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Filtrar y ordenar"
        >
          <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.topAccent} />

            <div className={styles.panelHeader}>
              <div>
                {(nombreClub || logoClub) && (
                  <div className={styles.clubMeta}>
                    {logoClub ? (
                      <img src={logoClub} alt="" className={styles.clubLogo} />
                    ) : null}
                    {nombreClub ? (
                      <span className={styles.clubTag}>{nombreClub}</span>
                    ) : null}
                    <span className={styles.planTag}>{funciones.etiqueta}</span>
                  </div>
                )}
                <h3 className={styles.panelTitulo}>Filtrar y ordenar</h3>
              </div>

              <div className={styles.panelHeaderAcciones}>
                <button
                  type="button"
                  className={styles.linkBorrar}
                  onClick={borrarTodo}
                >
                  Borrar todo
                </button>
                <button
                  type="button"
                  className={styles.btnCerrar}
                  onClick={() => setPanelAbierto(false)}
                  aria-label="Cerrar panel de filtros"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className={styles.panelBody}>
              <section className={styles.seccion}>
                <p className={styles.seccionTitulo}>Estado de cuota</p>
                <div className={styles.chips}>
                  <Chip
                    activo={filtroEstado === 'TODOS'}
                    onClick={() => setFiltroEstado('TODOS')}
                  >
                    Todos
                  </Chip>
                  <Chip
                    activo={filtroEstado === 'AL_DIA'}
                    onClick={() => setFiltroEstado('AL_DIA')}
                  >
                    Al día
                  </Chip>
                  <Chip
                    activo={filtroEstado === 'VENCIDA'}
                    onClick={() => setFiltroEstado('VENCIDA')}
                  >
                    Cuota vencida
                  </Chip>
                </div>
              </section>

              {funciones.filtroClub && clubesNormalizados.length > 0 && (
                <section className={styles.seccion}>
                  <p className={styles.seccionTitulo}>Club / Sede</p>
                  <div className={styles.chips}>
                    <Chip
                      activo={filtroClub === 'TODOS'}
                      onClick={() => setFiltroClub('TODOS')}
                    >
                      Todos
                    </Chip>
                    {clubesNormalizados.map((itemClub) => (
                      <Chip
                        key={itemClub}
                        activo={filtroClub === itemClub}
                        onClick={() => setFiltroClub(itemClub)}
                      >
                        {formatearClub(itemClub, club)}
                      </Chip>
                    ))}
                  </div>
                </section>
              )}

              <section className={styles.seccion}>
                <p className={styles.seccionTitulo}>Disciplina</p>
                {funciones.filtroDisciplina ? (
                  disciplinasNormalizadas.length > 0 ? (
                    <div className={styles.chips}>
                      <Chip
                        activo={filtroDisciplina === 'TODOS'}
                        onClick={() => setFiltroDisciplina('TODOS')}
                      >
                        Todas
                      </Chip>
                      {disciplinasNormalizadas.map((disc) => (
                        <Chip
                          key={disc}
                          activo={filtroDisciplina === disc}
                          onClick={() => setFiltroDisciplina(disc)}
                        >
                          {disc}
                        </Chip>
                      ))}
                    </div>
                  ) : (
                    <p className={styles.sinDatos}>No hay disciplinas disponibles.</p>
                  )
                ) : (
                  <div className={styles.avisoPlan}>
                    <span>
                      El filtro por disciplina requiere <strong>Plan Intermedio</strong> o
                      superior (actual: {funciones.etiqueta}).
                    </span>
                    {typeof onSolicitarUpgrade === 'function' && (
                      <button
                        type="button"
                        className={styles.btnUpgrade}
                        onClick={() => onSolicitarUpgrade(funciones.codigo)}
                      >
                        Mejorar plan
                      </button>
                    )}
                  </div>
                )}
              </section>

              <section className={styles.seccion}>
                <p className={styles.seccionTitulo}>Orden</p>
                <label className={styles.switchRow}>
                  <input
                    type="checkbox"
                    checked={Boolean(ordenarAZ)}
                    onChange={() => setOrdenarAZ(!ordenarAZ)}
                    className={styles.switchInput}
                  />
                  <span className={styles.switchTrack}>
                    <span className={styles.switchThumb} />
                  </span>
                  <span className={styles.switchLabel}>Ordenar A - Z</span>
                </label>
              </section>
            </div>

            <div className={styles.panelFooter}>
              <button
                type="button"
                className={styles.btnMostrar}
                onClick={() => setPanelAbierto(false)}
              >
                Ver resultados
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}