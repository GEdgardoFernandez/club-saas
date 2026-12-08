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

  return {
    codigo,
    ...base,
  };
}

const NUEVA_DISCIPLINA_INICIAL = {
  nombre: '',
  rama: '',
  categoria: '',
  plan: '',
  limite_semanal: '',
  monto: '',
};

export default function ModalDisciplinas({
  isOpen,
  onClose,
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) {
  const [disciplinas, setDisciplinas] = useState([]);
  const [editando, setEditando] = useState({});
  const [nuevaDisc, setNuevaDisc] = useState(NUEVA_DISCIPLINA_INICIAL);
  const [creando, setCreando] = useState(false);
  const [guardando, setGuardando] = useState(null);
  const [cargandoLista, setCargandoLista] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const permisos = useMemo(
    () => resolverPermisosDisciplinas(club, plan),
    [club, plan]
  );

  useEffect(() => {
    if (!isOpen || guardando !== null || creando) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, guardando, creando, onClose]);

  const cargarDisciplinas = async () => {
    setCargandoLista(true);
    try {
      const token = localStorage.getItem('token');
      const r = await fetch(`${API_URL}/disciplinas`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await r.json().catch(() => []);
      if (!r.ok) {
        throw new Error(data?.error || 'No se pudieron cargar las disciplinas');
      }
      const lista = Array.isArray(data) ? data : data?.disciplinas || [];
      setDisciplinas(lista);
      const montos = {};
      lista.forEach((d) => {
        montos[d.id] = d.monto ?? '';
      });
      setEditando(montos);
    } catch (err) {
      setFeedback({
        tipo: 'error',
        texto: err?.message || 'Error al cargar las disciplinas',
      });
    } finally {
      setCargandoLista(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    setNuevaDisc(NUEVA_DISCIPLINA_INICIAL);
    cargarDisciplinas();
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

  const handleCrearDisciplina = async (e) => {
    e.preventDefault();
    if (!permisos.editarPrecios) {
      setFeedback({
        tipo: 'plan',
        texto: `La carga de categorías y membresías requiere Plan Intermedio o superior (actual: ${permisos.etiqueta}).`,
      });
      return;
    }

    const nombreLimpio = nuevaDisc.nombre.trim();
    const montoNum = parseFloat(nuevaDisc.monto);
    if (!nombreLimpio || Number.isNaN(montoNum) || montoNum < 0) {
      setFeedback({
        tipo: 'error',
        texto: 'Completá el nombre de la disciplina/gimnasio y un monto válido.',
      });
      return;
    }

    setCreando(true);
    setFeedback(null);

    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/disciplinas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          nombre: nombreLimpio,
          rama: nuevaDisc.rama.trim() || null,
          categoria: nuevaDisc.categoria.trim() || null,
          plan: nuevaDisc.plan.trim() || null,
          limite_semanal: nuevaDisc.limite_semanal ? Number(nuevaDisc.limite_semanal) : null,
          monto: montoNum,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Error al crear la disciplina');
      }

      setNuevaDisc(NUEVA_DISCIPLINA_INICIAL);
      await cargarDisciplinas();
      setFeedback({
        tipo: 'ok',
        texto: 'Disciplina / Membresía agregada correctamente.',
      });
    } catch (err) {
      setFeedback({
        tipo: 'error',
        texto: err?.message || 'Error al crear la disciplina.',
      });
    } finally {
      setCreando(false);
    }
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

  const handleEliminar = async (id) => {
    if (!permisos.editarPrecios) return;
    setGuardando(id);
    setFeedback(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${API_URL}/disciplinas/${id}`, {
        method: 'DELETE',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Error al desactivar la disciplina');
      }
      setDisciplinas((prev) => prev.filter((d) => d.id !== id));
      setFeedback({ tipo: 'ok', texto: 'Categoría desactivada.' });
    } catch (err) {
      setFeedback({ tipo: 'error', texto: err?.message || 'Error al eliminar.' });
    } finally {
      setGuardando(null);
    }
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget && guardando === null && !creando) {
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
      aria-label="Gestión de Disciplinas, Categorías y Gimnasio"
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
            <h3>Disciplinas, Categorías y Membresías de Gimnasio</h3>
            <p className={styles.sub}>
              {permisos.editarPrecios
                ? 'Creá categorías deportivas, planes de gimnasio y actualizá sus aranceles'
                : 'Visualización de disciplinas (edición habilitada desde Plan Intermedio)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeButton}
            disabled={guardando !== null || creando}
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
                crear o editar categorías y precios.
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

          {permisos.editarPrecios && (
            <form onSubmit={handleCrearDisciplina} className={styles.formNueva}>
              <input
                type="text"
                placeholder="Disciplina (Ej: Vóley, Gimnasio)"
                value={nuevaDisc.nombre}
                onChange={(e) => setNuevaDisc((p) => ({ ...p, nombre: e.target.value }))}
                disabled={creando}
                required
              />
              <input
                type="text"
                placeholder="Rama (Ej: Masculino / Femenino)"
                value={nuevaDisc.rama}
                onChange={(e) => setNuevaDisc((p) => ({ ...p, rama: e.target.value }))}
                disabled={creando}
              />
              <input
                type="text"
                placeholder="Categoría o Plan Gym (Ej: Sub-18 / Pase Libre)"
                value={nuevaDisc.categoria || nuevaDisc.plan}
                onChange={(e) => {
                  const val = e.target.value;
                  const esGym = nuevaDisc.nombre.toLowerCase().includes('gimnasio');
                  setNuevaDisc((p) => ({
                    ...p,
                    categoria: esGym ? '' : val,
                    plan: esGym ? val : '',
                  }));
                }}
                disabled={creando}
              />
              <input
                type="number"
                min="1"
                placeholder="Días/sem (opc.)"
                value={nuevaDisc.limite_semanal}
                onChange={(e) => setNuevaDisc((p) => ({ ...p, limite_semanal: e.target.value }))}
                disabled={creando}
              />
              <input
                type="number"
                min="0"
                step="any"
                placeholder="Precio $"
                value={nuevaDisc.monto}
                onChange={(e) => setNuevaDisc((p) => ({ ...p, monto: e.target.value }))}
                disabled={creando}
                required
              />
              <button type="submit" className={styles.btnGuardar} disabled={creando}>
                {creando ? 'Agregando...' : '+ Agregar'}
              </button>
            </form>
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
            <p className={styles.mensajeEstado}>
              No hay disciplinas ni planes de gimnasio cargados todavía.
            </p>
          ) : (
            <div className={styles.scrollTabla}>
              <table className={styles.tabla}>
                <thead>
                  <tr>
                    <th>Disciplina</th>
                    <th>Rama</th>
                    <th>Categoría / Plan</th>
                    <th>Límite sem.</th>
                    <th>Precio mensual</th>
                    <th className={styles.colAccion}>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {disciplinas.map((d) => (
                    <tr key={d.id}>
                      <td className={styles.nombreDisc}>{d.nombre}</td>
                      <td>{d.rama || '—'}</td>
                      <td>{d.categoria || d.plan || '—'}</td>
                      <td>{d.limite_semanal ? `${d.limite_semanal} días` : 'Libre'}</td>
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
                        >
                          {guardando === d.id ? '...' : 'Guardar'}
                        </button>
                        {permisos.editarPrecios && (
                          <button
                            type="button"
                            className={styles.btnCerrar}
                            onClick={() => handleEliminar(d.id)}
                            disabled={guardando === d.id}
                            title="Desactivar categoría"
                          >
                            ✕
                          </button>
                        )}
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
            disabled={guardando !== null || creando}
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}