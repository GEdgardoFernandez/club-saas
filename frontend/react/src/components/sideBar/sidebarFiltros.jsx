import { useState } from 'react';
import styles from './sidebarFiltros.module.css';

// Normaliza el club: fusiona "codeva" dentro de "codeba"
function normalizarClub(club) {
  const c = (club || '').toLowerCase();
  if (c === 'codeva') return 'codeba';
  return c;
}

function formatearClub(club) {
  const mapa = { codeba: 'CODEBA', unap: 'UNAV' };
  return mapa[normalizarClub(club)] || club;
}

// Normaliza la disciplina: agrupa variantes por acentos/mayúsculas y descarta valores basura
export function normalizarDisciplina(disciplina) {
  if (!disciplina) return null;
  const sinAcentos = disciplina
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (sinAcentos === 'voley') return 'Vóley';
  if (sinAcentos === 'gimnasio') return 'Gimnasio';
  if (sinAcentos === 'newcom') return 'Newcom';
  if (sinAcentos === 'ninguno' || sinAcentos === '') return null;
  return disciplina;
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
  setOrdenarAZ
}) {
  const [panelAbierto, setPanelAbierto] = useState(false);

  // Clubes y disciplinas ya normalizados y sin duplicados
  const clubesNormalizados = Array.from(
    new Set(clubesDisponibles.map((c) => normalizarClub(c)))
  );

  const disciplinasNormalizadas = Array.from(
    new Set(disciplinasDisponibles.map((d) => normalizarDisciplina(d)).filter(Boolean))
  );

  const filtrosActivos =
    (filtroEstado !== 'TODOS' ? 1 : 0) +
    (filtroClub !== 'TODOS' ? 1 : 0) +
    (filtroDisciplina !== 'TODOS' ? 1 : 0) +
    (ordenarAZ ? 1 : 0);

  const borrarTodo = () => {
    setFiltroEstado('TODOS');
    setFiltroClub('TODOS');
    setFiltroDisciplina('TODOS');
    setOrdenarAZ(false);
  };

  const Chip = ({ activo, onClick, children }) => (
    <button
      type="button"
      className={`${styles.chip} ${activo ? styles.chipActivo : ''}`}
      onClick={onClick}
    >
      {activo && <span className={styles.check}>✓</span>}
      {children}
    </button>
  );

  return (
    <>
      {/* ── Barra superior: solo el botón disparador ── */}
      <div className={styles.barra}>
        <button className={styles.btnAbrir} onClick={() => setPanelAbierto(true)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="18" x2="20" y2="18" />
            <circle cx="9" cy="6" r="2" fill="currentColor" />
            <circle cx="15" cy="12" r="2" fill="currentColor" />
            <circle cx="9" cy="18" r="2" fill="currentColor" />
          </svg>
          Filtrar y ordenar
          {filtrosActivos > 0 && <span className={styles.badge}>{filtrosActivos}</span>}
        </button>
      </div>

      {/* ── Panel lateral con overlay oscuro ── */}
      {panelAbierto && (
        <div className={styles.overlay} onClick={() => setPanelAbierto(false)}>
          <div className={styles.panel} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <h3 className={styles.panelTitulo}>Filtrar y ordenar</h3>
              <div className={styles.panelHeaderAcciones}>
                <button className={styles.linkBorrar} onClick={borrarTodo}>Borrar todo</button>
                <button className={styles.btnCerrar} onClick={() => setPanelAbierto(false)}>✕</button>
              </div>
            </div>

            <div className={styles.panelBody}>
              {/* Estado — aplica al toque */}
              <section className={styles.seccion}>
                <p className={styles.seccionTitulo}>Estado de cuota</p>
                <div className={styles.chips}>
                  <Chip activo={filtroEstado === 'TODOS'} onClick={() => setFiltroEstado('TODOS')}>Todos</Chip>
                  <Chip activo={filtroEstado === 'AL_DIA'} onClick={() => setFiltroEstado('AL_DIA')}>Al día</Chip>
                  <Chip activo={filtroEstado === 'VENCIDA'} onClick={() => setFiltroEstado('VENCIDA')}>Cuota vencida</Chip>
                </div>
              </section>

              {/* Club — aplica al toque */}
              {clubesNormalizados.length > 0 && (
                <section className={styles.seccion}>
                  <p className={styles.seccionTitulo}>Club</p>
                  <div className={styles.chips}>
                    <Chip activo={filtroClub === 'TODOS'} onClick={() => setFiltroClub('TODOS')}>Todos</Chip>
                    {clubesNormalizados.map((club) => (
                      <Chip key={club} activo={filtroClub === club} onClick={() => setFiltroClub(club)}>
                        {formatearClub(club)}
                      </Chip>
                    ))}
                  </div>
                </section>
              )}

              {/* Disciplina — aplica al toque */}
              {disciplinasNormalizadas.length > 0 && (
                <section className={styles.seccion}>
                  <p className={styles.seccionTitulo}>Disciplina</p>
                  <div className={styles.chips}>
                    <Chip activo={filtroDisciplina === 'TODOS'} onClick={() => setFiltroDisciplina('TODOS')}>Todas</Chip>
                    {disciplinasNormalizadas.map((disc) => (
                      <Chip key={disc} activo={filtroDisciplina === disc} onClick={() => setFiltroDisciplina(disc)}>
                        {disc}
                      </Chip>
                    ))}
                  </div>
                </section>
              )}

              {/* Orden — aplica al toque */}
              <section className={styles.seccion}>
                <p className={styles.seccionTitulo}>Orden</p>
                <label className={styles.switchRow}>
                  <input
                    type="checkbox"
                    checked={ordenarAZ}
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
              <button className={styles.btnMostrar} onClick={() => setPanelAbierto(false)}>
                Ver resultados
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}