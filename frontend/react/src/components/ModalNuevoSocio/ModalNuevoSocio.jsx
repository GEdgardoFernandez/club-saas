import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import Webcam from 'react-webcam';
import styles from './ModalNuevoSocio.module.css';
import useModalNuevoSocio from '../../hooks/useModalNuevoSocio';

const PERMISOS_ALTA_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    multidisciplina: false,
    fotoCarnet: false,
    controlAptos: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    multidisciplina: true,
    fotoCarnet: true,
    controlAptos: true,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    multidisciplina: true,
    fotoCarnet: true,
    controlAptos: true,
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

function resolverFuncionesAlta(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );
  const base = PERMISOS_ALTA_POR_PLAN[codigo] || PERMISOS_ALTA_POR_PLAN.AVANZADO;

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
      multidisciplina:
        set.has('disciplinas') ||
        set.has('multidisciplina') ||
        base.multidisciplina,
      fotoCarnet:
        set.has('foto_carnet') ||
        set.has('webcam') ||
        set.has('storage_fotos') ||
        base.fotoCarnet,
      controlAptos:
        set.has('control_aptos') || set.has('aptos') || base.controlAptos,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      multidisciplina:
        custom.multidisciplina ??
        custom.disciplinas ??
        base.multidisciplina,
      fotoCarnet:
        custom.fotoCarnet ??
        custom.foto_carnet ??
        custom.webcam ??
        base.fotoCarnet,
      controlAptos:
        custom.controlAptos ?? custom.control_aptos ?? base.controlAptos,
    };
  }

  return {
    codigo,
    ...base,
  };
}

const ModalNuevoSocio = ({
  isOpen,
  onClose,
  onSocioCreado,
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) => {
  const {
    formData,
    loading,
    esAdmin,
    handleChange,
    setFotoWebcam,
    handleSubmit,
    opcionesGimnasio,
    opcionesNewcom,
    opcionesVoleyFiltradas,
  } = useModalNuevoSocio(onSocioCreado, onClose, isOpen);

  const webcamRef = useRef(null);
  const [camaraEncendida, setCamaraEncendida] = useState(false);

  const funciones = useMemo(() => resolverFuncionesAlta(club, plan), [club, plan]);

  useEffect(() => {
    if (!isOpen || !club?.slug) return;
    if (formData?.club !== club.slug) {
      handleChange({ target: { name: 'club', value: club.slug } });
    }
  }, [isOpen, club?.slug, formData?.club, handleChange]);

  useEffect(() => {
    if (!isOpen || loading) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCamaraEncendida(false);
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  const capturarFoto = useCallback(
    (e) => {
      e.preventDefault();
      if (!funciones.fotoCarnet || !webcamRef.current) return;
      const imagenBase64 = webcamRef.current.getScreenshot();
      if (imagenBase64) {
        setFotoWebcam(imagenBase64);
        setCamaraEncendida(false);
      }
    },
    [funciones.fotoCarnet, webcamRef, setFotoWebcam]
  );

  const descartarFoto = (e) => {
    e.preventDefault();
    if (!funciones.fotoCarnet) return;
    setFotoWebcam('');
    setCamaraEncendida(true);
  };

  const handleCerrarSeguro = () => {
    if (loading) return;
    setCamaraEncendida(false);
    onClose?.();
  };

  if (!isOpen) return null;

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#16a34a';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || 'Institución';

  const estiloTema = {
    '--alta-primary': colorPrimario,
    '--alta-secondary': colorSecundario,
    '--alta-accent': colorAcento,
  };

  const voleyLista = Array.isArray(opcionesVoleyFiltradas) ? opcionesVoleyFiltradas : [];
  const newcomLista = Array.isArray(opcionesNewcom) ? opcionesNewcom : [];
  const gimnasioLista = Array.isArray(opcionesGimnasio) ? opcionesGimnasio : [];

  const planGymSeleccionado = formData.disciplina_id
    ? gimnasioLista.find((g) => Number(g.id) === parseInt(formData.disciplina_id, 10))
    : null;

  return (
    <div
      className={styles.overlay}
      style={estiloTema}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCerrarSeguro();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Ficha de Inscripción Oficial"
    >
      <div className={styles.container}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div>
            <div className={styles.headerMeta}>
              {logoClub ? <img src={logoClub} alt="" className={styles.clubLogo} /> : null}
              <span className={styles.clubBadge}>{nombreClub}</span>
              <span className={styles.planBadge}>{funciones.etiqueta}</span>
            </div>
            <h3>Ficha de Inscripción Oficial</h3>
            <p className={styles.sub}>Campos obligatorios marcados con (*)</p>
          </div>
          <button
            type="button"
            onClick={handleCerrarSeguro}
            className={styles.closeButton}
            disabled={loading}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.body}>
            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label htmlFor="alta-nombre">Nombre y Apellido *</label>
                <input
                  id="alta-nombre"
                  type="text"
                  name="nombre"
                  value={formData.nombre}
                  onChange={handleChange}
                  required
                  placeholder="Ej: Ana García"
                  disabled={loading}
                />
              </div>
              <div className={styles.formGroup}>
                <label htmlFor="alta-dni">DNI / Documento *</label>
                <input
                  id="alta-dni"
                  type="text"
                  inputMode="numeric"
                  name="dni"
                  value={formData.dni}
                  onChange={handleChange}
                  required
                  placeholder="Ej: 35123456"
                  disabled={loading}
                />
              </div>
            </div>

            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label htmlFor="alta-fecha-nac">Fecha de Nacimiento *</label>
                <input
                  id="alta-fecha-nac"
                  type="date"
                  name="fecha_nacimiento"
                  value={formData.fecha_nacimiento}
                  onChange={handleChange}
                  required
                  disabled={loading}
                />
              </div>
              <div className={styles.formGroup}>
                <label htmlFor="alta-tipo">Tipo de Socio *</label>
                <select
                  id="alta-tipo"
                  name="tipo_socio"
                  value={formData.tipo_socio}
                  onChange={handleChange}
                  disabled={loading}
                >
                  <option value="REGULAR">REGULAR</option>
                  {esAdmin && (
                    <>
                      <option value="STAFF">STAFF (Solo Admin)</option>
                      <option value="CORTESIA">CORTESÍA (Solo Admin)</option>
                    </>
                  )}
                </select>
              </div>
            </div>

            <div className={styles.row}>
              <div className={styles.formGroup}>
                <label htmlFor="alta-email">Email</label>
                <input
                  id="alta-email"
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="correo@ejemplo.com"
                  disabled={loading}
                />
              </div>
              <div className={styles.formGroup}>
                <label htmlFor="alta-telefono">Teléfono</label>
                <input
                  id="alta-telefono"
                  type="text"
                  name="telefono"
                  value={formData.telefono}
                  onChange={handleChange}
                  placeholder="264xxxxxxx"
                  disabled={loading}
                />
              </div>
            </div>

            {/* Disciplina condicionada por plan */}
            {funciones.multidisciplina ? (
              <>
                <div className={styles.row}>
                  <div className={styles.formGroup}>
                    <label>Institución</label>
                    <input
                      type="text"
                      value={nombreClub}
                      disabled
                      className={styles.inputReadonly}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label htmlFor="alta-disciplina">Disciplina / Deporte *</label>
                    <select
                      id="alta-disciplina"
                      name="disciplina"
                      value={formData.disciplina}
                      onChange={handleChange}
                      required
                      disabled={loading}
                    >
                      <option value="">-- Seleccionar Actividad --</option>
                      <option value="Vóley">Vóley</option>
                      <option value="Newcom">Newcom</option>
                      <option value="Gimnasio">Gimnasio</option>
                    </select>
                  </div>
                </div>

                {formData.disciplina === 'Vóley' && (
                  <div className={styles.row}>
                    <div className={styles.formGroup}>
                      <label htmlFor="alta-rama-voley">Rama *</label>
                      <select
                        id="alta-rama-voley"
                        name="rama"
                        value={formData.rama}
                        onChange={handleChange}
                        required
                        disabled={loading}
                      >
                        <option value="">-- Seleccionar Rama --</option>
                        <option value="Masculino">Masculino</option>
                        <option value="Femenino">Femenino</option>
                      </select>
                    </div>
                    <div className={styles.formGroup}>
                      <label htmlFor="alta-cat-voley">Categoría Vóley *</label>
                      <select
                        id="alta-cat-voley"
                        name="disciplina_id"
                        value={formData.disciplina_id}
                        onChange={handleChange}
                        required
                        disabled={loading}
                      >
                        <option value="">-- Seleccionar Categoría --</option>
                        {voleyLista.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.categoria} (${d.monto})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {formData.disciplina === 'Newcom' && (
                  <div className={styles.row}>
                    <div className={styles.formGroup}>
                      <label htmlFor="alta-cat-newcom">Categoría Newcom *</label>
                      <select
                        id="alta-cat-newcom"
                        name="disciplina_id"
                        value={formData.disciplina_id}
                        onChange={handleChange}
                        required
                        disabled={loading}
                      >
                        <option value="">-- Seleccionar Opción --</option>
                        {newcomLista.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.categoria} (${d.monto})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.formGroup}>
                      <label>Rama / Restricción</label>
                      <input
                        type="text"
                        disabled
                        value="Mixto / Mayores Única"
                        className={styles.inputReadonly}
                      />
                    </div>
                  </div>
                )}

                {formData.disciplina === 'Gimnasio' && (
                  <div className={styles.row}>
                    <div className={styles.formGroup}>
                      <label htmlFor="alta-plan-gym">Plan Gym Seleccionado *</label>
                      <select
                        id="alta-plan-gym"
                        name="disciplina_id"
                        value={formData.disciplina_id}
                        onChange={handleChange}
                        required
                        disabled={loading}
                      >
                        <option value="">-- Seleccionar Plan --</option>
                        {gimnasioLista.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.plan} (${d.monto})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className={styles.formGroup}>
                      <label>Límite Automatizado</label>
                      <input
                        type="text"
                        disabled
                        className={styles.inputReadonly}
                        value={
                          planGymSeleccionado
                            ? `${planGymSeleccionado.limite_semanal || 'Ilimitado'} ingresos`
                            : 'Seleccione un plan'
                        }
                      />
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className={styles.avisoPlan}>
                <span>
                  La asignación de disciplinas está habilitada desde <strong>Plan Intermedio</strong>{' '}
                  (actual: {funciones.etiqueta}).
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

            {/* Fotografía de identidad condicionada por plan */}
            <div className={styles.row}>
              <div className={styles.webcamSection}>
                <label className={styles.webcamLabel}>
                  Fotografía de Identidad para Carnet
                </label>

                {funciones.fotoCarnet ? (
                  <div className={styles.webcamBox}>
                    {camaraEncendida && !formData.foto_url && (
                      <div className={styles.webcamWrapper}>
                        <Webcam
                          audio={false}
                          ref={webcamRef}
                          screenshotFormat="image/jpeg"
                          videoConstraints={{ width: 400, height: 400, facingMode: 'user' }}
                          className={styles.webcamElement}
                        />
                        <button
                          type="button"
                          onClick={capturarFoto}
                          className={styles.btnCapture}
                        >
                          Capturar fotografía
                        </button>
                      </div>
                    )}

                    {formData.foto_url && (
                      <div className={styles.previewWrapper}>
                        <img
                          src={formData.foto_url}
                          alt="Previsualización carnet"
                          className={styles.avatarPreview}
                        />
                        <div className={styles.previewControls}>
                          <p className={styles.successText}>Imagen acoplada con éxito</p>
                          <button
                            type="button"
                            onClick={descartarFoto}
                            className={styles.btnRecapture}
                          >
                            Repetir captura
                          </button>
                        </div>
                      </div>
                    )}

                    {!camaraEncendida && !formData.foto_url && (
                      <div className={styles.neutralWrapper}>
                        <div className={styles.placeholderIcon} aria-hidden="true">
                          ○
                        </div>
                        <button
                          type="button"
                          onClick={() => setCamaraEncendida(true)}
                          className={styles.btnStartCam}
                        >
                          Activar webcam
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className={styles.avisoPlan}>
                    <span>
                      La captura de foto para carnet requiere <strong>Plan Intermedio</strong> o
                      superior.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {funciones.controlAptos && (
              <div className={styles.requisitosSection}>
                <h4 className={styles.sectionTitle}>Documentación Requerida</h4>
                <div className={styles.checkboxGrid}>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      name="apto_medico"
                      checked={Boolean(formData.apto_medico)}
                      onChange={handleChange}
                      disabled={loading}
                    />
                    <span>Apto Médico Presentado</span>
                  </label>
                  <label className={styles.checkboxLabel}>
                    <input
                      type="checkbox"
                      name="apto_comportamiento"
                      checked={Boolean(formData.apto_comportamiento)}
                      onChange={handleChange}
                      disabled={loading}
                    />
                    <span>Firma Acuerdo Convivencia</span>
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className={styles.footer}>
            <button
              type="button"
              onClick={handleCerrarSeguro}
              className={styles.btnCancel}
              disabled={loading}
            >
              Cancelar
            </button>
            <button type="submit" className={styles.btnSubmit} disabled={loading}>
              {loading ? 'Guardando...' : 'Guardar Ficha'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ModalNuevoSocio;