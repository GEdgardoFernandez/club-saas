import React, { useEffect, useMemo, useState } from 'react';
import styles from './ModalCrearProfesor.module.css';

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

function resolverPermisoProfesores(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );

  const etiquetas = {
    BASICO: 'Plan Básico',
    INTERMEDIO: 'Plan Intermedio',
    AVANZADO: 'Plan Avanzado',
  };

  const custom =
    club.funciones_plan ||
    club.funcionesPlan ||
    club.features ||
    club.permisos_plan ||
    null;

  let permitido = codigo === 'INTERMEDIO' || codigo === 'AVANZADO';

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    if (
      set.has('profesores') ||
      set.has('gestion_profesores') ||
      set.has('crear_profesor')
    ) {
      permitido = true;
    }
  } else if (custom && typeof custom === 'object') {
    if (
      custom.gestionProfesores !== undefined ||
      custom.gestion_profesores !== undefined ||
      custom.profesores !== undefined
    ) {
      permitido = Boolean(
        custom.gestionProfesores ?? custom.gestion_profesores ?? custom.profesores
      );
    }
  }

  return {
    codigo,
    etiqueta: etiquetas[codigo] || 'Plan Avanzado',
    permitido,
  };
}

const ModalCrearProfesor = ({
  onClose,
  onGuardar,
  disciplinas = [],
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) => {
  const [formData, setFormData] = useState({
    nombre_apellido: '',
    numero_personal: '',
    dni: '',
    disciplina_id: '',
  });
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  const permiso = useMemo(() => resolverPermisoProfesores(club, plan), [club, plan]);

  useEffect(() => {
    if (cargando) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cargando, onClose]);

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || '';

  const estiloTema = {
    '--prof-primary': colorPrimario,
    '--prof-secondary': colorSecundario,
    '--prof-accent': colorAcento,
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!permiso.permitido) {
      setError(
        `El alta de profesores requiere Plan Intermedio o superior (actual: ${permiso.etiqueta}).`
      );
      return;
    }

    if (!formData.disciplina_id) {
      setError('Seleccioná una disciplina válida.');
      return;
    }

    setCargando(true);

    const dataToSend = {
      ...formData,
      nombre_apellido: formData.nombre_apellido.trim(),
      numero_personal: formData.numero_personal.trim(),
      dni: formData.dni.trim(),
      disciplina_id: parseInt(formData.disciplina_id, 10),
    };

    try {
      const resultado = await onGuardar(dataToSend);
      setCargando(false);

      const exito =
        typeof resultado === 'boolean' ? resultado : Boolean(resultado?.exito);

      if (exito) {
        onClose?.();
      } else {
        setError(
          resultado?.mensaje ||
            'No se pudo guardar el profesor. Revisá los datos e intentá nuevamente.'
        );
      }
    } catch {
      setCargando(false);
      setError('Ocurrió un error al comunicarse con el servidor.');
    }
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget && !cargando) {
      onClose?.();
    }
  };

  const listaDisciplinas = Array.isArray(disciplinas) ? disciplinas : [];

  return (
    <div
      className={styles.overlay}
      style={estiloTema}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label="Nuevo Profesor"
    >
      <div className={styles.modal}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div>
            {(nombreClub || logoClub) && (
              <div className={styles.clubTag}>
                {logoClub ? <img src={logoClub} alt="" className={styles.clubLogo} /> : null}
                <span>{nombreClub || 'Institución'}</span>
                <span className={styles.planPill}>{permiso.etiqueta}</span>
              </div>
            )}
            <h2>Nuevo Profesor</h2>
            <p className={styles.subtitulo}>Asigná datos personales y disciplina</p>
          </div>

          <button
            type="button"
            className={styles.btnCerrarTop}
            onClick={onClose}
            disabled={cargando}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        {!permiso.permitido && (
          <div className={styles.avisoPlan}>
            <span>
              La gestión de profesores requiere <strong>Plan Intermedio</strong> o superior
              (actual: {permiso.etiqueta}).
            </span>
            {typeof onSolicitarUpgrade === 'function' && (
              <button
                type="button"
                className={styles.btnUpgrade}
                onClick={() => onSolicitarUpgrade(permiso.codigo)}
              >
                Mejorar plan
              </button>
            )}
          </div>
        )}

        {error && (
          <div className={styles.errorMessage} role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.campo}>
            <label htmlFor="prof-nombre">Nombre y Apellido</label>
            <input
              id="prof-nombre"
              type="text"
              placeholder="Ej: Martín Palermo"
              value={formData.nombre_apellido}
              onChange={(e) =>
                setFormData({ ...formData, nombre_apellido: e.target.value })
              }
              disabled={cargando || !permiso.permitido}
              required
            />
          </div>

          <div className={styles.filaDoble}>
            <div className={styles.campo}>
              <label htmlFor="prof-personal">Número Personal</label>
              <input
                id="prof-personal"
                type="text"
                placeholder="Ej: LEG-104"
                value={formData.numero_personal}
                onChange={(e) =>
                  setFormData({ ...formData, numero_personal: e.target.value })
                }
                disabled={cargando || !permiso.permitido}
                required
              />
            </div>

            <div className={styles.campo}>
              <label htmlFor="prof-dni">DNI</label>
              <input
                id="prof-dni"
                type="text"
                inputMode="numeric"
                placeholder="Ej: 30111222"
                value={formData.dni}
                onChange={(e) => setFormData({ ...formData, dni: e.target.value })}
                disabled={cargando || !permiso.permitido}
                required
              />
            </div>
          </div>

          <div className={styles.campo}>
            <label htmlFor="prof-disciplina">Disciplina y Categoría</label>
            <select
              id="prof-disciplina"
              value={formData.disciplina_id}
              onChange={(e) =>
                setFormData({ ...formData, disciplina_id: e.target.value })
              }
              disabled={cargando || !permiso.permitido}
              required
            >
              <option value="">Seleccione una disciplina</option>
              {listaDisciplinas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nombre}
                  {d.categoria ? ` — ${d.categoria}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.buttons}>
            <button
              type="button"
              className={styles.btnCancelar}
              onClick={onClose}
              disabled={cargando}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className={styles.btnGuardar}
              disabled={cargando || !permiso.permitido}
            >
              {cargando ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModalCrearProfesor;