import { useEffect, useMemo, useState } from 'react';
import styles from './ModalDisciplinas.module.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const PERMISOS_DISCIPLINAS_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    verDisciplinas: true,
    editarPrecios: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    verDisciplinas: true,
    editarPrecios: true,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    verDisciplinas: true,
    editarPrecios: true,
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

function resolverPermisosDisciplinas(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );
  const base =
    PERMISOS_DISCIPLINAS_POR_PLAN[codigo] || PERMISOS_DISCIPLINAS_POR_PLAN.AVANZADO;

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
      verDisciplinas: true,
      editarPrecios:
        set.has('editar_precios') ||
        set.has('disciplinas_precios') ||
        set.has('gestion_disciplinas') ||
        base.editarPrecios,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      verDisciplinas: true,
      editarPrecios:
        custom.editarPrecios ??
        custom.editar_precios ??
        custom.gestionDisciplinas ??
        base.editarPrecios,
    };
  }

  return {
    codigo,
    ...base,
  };
}

export default function ModalDisciplinas({
  isOpen,
  onClose,
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) {
  const [disciplinas, setDisciplinas] = useState([]);
  const [editando, setEditando] = useState({});
  const [guardando, setGuardando] = useState(null);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [feedback, setFeedback] = useState(null); // { tipo: 'ok' | 'error' | 'plan', texto: string }

  const permisos = useMemo(
    () => resolverPermisosDisciplinas(club, plan),
    [club, plan]
  );

  useEffect(() => {
    if (!isOpen || guardando !== null) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, guardando, onClose]);

  useEffect(() => {
    if (!isOpen) return;

    let cancelado = false;
    setCargandoLista(true);
    setFeedback(null);

    const token = localStorage.getItem('token');
    fetch(`${API_URL}/disciplinas`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then(async (r) => {
        const data = await r.json().catch(() => []);
        if (!r.ok) {
          throw new Error(data?.error || 'No se pudieron cargar las disciplinas');
        }
        return Array.isArray(data) ? data : data?.disciplinas || [];
      })
      .then((lista) => {
        if (cancelado) return;
        setDisciplinas(lista);
        const montos = {};
        lista.forEach((d) => {
          montos[d.id] = d.monto ?? '';
        });
        setEditando(montos);
      })
      .catch((err) => {
        if (cancelado) return;
        setFeedback({
          tipo: 'error',
          texto: err?.message || 'Error al cargar las disciplinas',
        });
      })
      .finally(() => {
        if (!cancelado) setCargandoLista(false);
      });

    return () => {
      cancelado = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#16a34a';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || '';

  const estiloTema = {
    '--disc-primary': colorPrimario,
    '--disc-secondary': colorSecundario,
    '--disc-accent': colorAcento,
  };

  const handleGuardar = async (id) => {
    if (!permisos.editarPrecios) {
      setFeedback({
        tipo: 'plan',
        texto: `La modificación de precios requiere Plan Intermedio o superior (actual: ${permisos.etiqueta}).`,
      });
      return;
    }

    const montoNum = parseFloat(editando[id]);
    if (Number.isNaN(montoNum) || montoNum < 0) {
      setFeedback({
        tipo: 'error',
        texto: 'Ingresá un monto válido mayor o igual a 0.',
      });
      return;
    }

    setGuardando(id);
    setFeedback(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/disciplinas/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ monto: montoNum }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Error al actualizar el precio');
      }

      setDisciplinas((prev) =>
        prev.map((d) => (d.id === id ? { ...d, monto: montoNum } : d))
      );
      setFeedback({
        tipo: 'ok',
        texto: 'Precio actualizado correctamente.',
      });
    } catch (err) {
      setFeedback({
        tipo: 'error',
        texto: err?.message || 'Error al actualizar el precio.',
      });
    } finally {
      setGuardando(null);
    }
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget && guardando === null) {
      onClose?.();
    }
  };

  return (
    <div
      className={styles.overlay}
      style={estiloTema}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label="Gestión de Precios por Disciplina"
    >
      <div className={styles.container}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div>
            <div className={styles.headerMeta}>
              {logoClub ? <img src={logoClub} alt="" className={styles.clubLogo} /> : null}
              {nombreClub ? <span className={styles.clubBadge}>{nombreClub}</span> : null}
              <span className={styles.planBadge}>{permisos.etiqueta}</span>
            </div>
            <h3>Gestión de Precios por Disciplina</h3>
            <p className={styles.sub}>
              {permisos.editarPrecios
                ? 'Administrá los aranceles mensuales de cada disciplina'
                : 'Visualización de disciplinas (edición habilitada desde Plan Intermedio)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeButton}
            disabled={guardando !== null}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        <div className={styles.body}>
          {!permisos.editarPrecios && (
            <div className={styles.avisoPlan}>
              <span>
                Tu institución está en <strong>{permisos.etiqueta}</strong>. Actualizá el plan para
                editar los precios de disciplinas.
              </span>
              {typeof onSolicitarUpgrade === 'function' && (
                <button
                  type="button"
                  className={styles.btnUpgrade}
                  onClick={() => onSolicitarUpgrade(permisos.codigo)}
                >
                  Mejorar plan
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={`${styles.feedback} ${
                feedback.tipo === 'ok'
                  ? styles.feedbackOk
                  : feedback.tipo === 'plan'
                  ? styles.feedbackPlan
                  : styles.feedbackError
              }`}
            >
              {feedback.texto}
            </div>
          )}

          {cargandoLista ? (
            <p className={styles.mensajeEstado}>Cargando disciplinas...</p>
          ) : disciplinas.length === 0 ? (
            <p className={styles.mensajeEstado}>No hay disciplinas registradas.</p>
          ) : (
            <div className={styles.scrollTabla}>
              <table className={styles.tabla}>
                <thead>
                  <tr>
                    <th>Disciplina</th>
                    <th>Rama</th>
                    <th>Categoría / Plan</th>
                    <th>Precio mensual</th>
                    <th className={styles.colAccion}>Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {disciplinas.map((d) => (
                    <tr key={d.id}>
                      <td className={styles.nombreDisc}>{d.nombre}</td>
                      <td>{d.rama || '—'}</td>
                      <td>{d.categoria || d.plan || '—'}</td>
                      <td>
                        <div className={styles.inputGroup}>
                          <span>$</span>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            aria-label={`Precio mensual de ${d.nombre}`}
                            value={editando[d.id] ?? ''}
                            disabled={!permisos.editarPrecios || guardando === d.id}
                            onChange={(e) =>
                              setEditando((prev) => ({
                                ...prev,
                                [d.id]: e.target.value,
                              }))
                            }
                            className={styles.inputMonto}
                          />
                        </div>
                      </td>
                      <td className={styles.colAccion}>
                        <button
                          type="button"
                          className={styles.btnGuardar}
                          onClick={() => handleGuardar(d.id)}
                          disabled={!permisos.editarPrecios || guardando === d.id}
                          title={
                            permisos.editarPrecios
                              ? 'Guardar precio'
                              : 'Disponible desde Plan Intermedio'
                          }
                        >
                          {guardando === d.id ? 'Guardando...' : 'Guardar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            onClick={onClose}
            className={styles.btnCerrar}
            disabled={guardando !== null}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}