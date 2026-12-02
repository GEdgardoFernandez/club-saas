import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import Webcam from 'react-webcam';
import styles from './modalModificarSocio.module.css';
import { useModalModificarSocio } from '../../hooks/useModalModificarSocio';

const PERMISOS_MODIFICAR_POR_PLAN = {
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

function resolverFuncionesModificar(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );
  const base =
    PERMISOS_MODIFICAR_POR_PLAN[codigo] || PERMISOS_MODIFICAR_POR_PLAN.AVANZADO;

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

export default function ModalModificarSocio({
  socio,
  onClose,
  onSocioActualizado,
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) {
  const {
    nombre,
    setNombre,
    apellido,
    setApellido,
    dni,
    setDni,
    email,
    setEmail,
    telefono,
    setTelefono,
    categoria,
    setCategoria,
    foto,
    setFoto,
    estado,
    setEstado,
    medioPago,
    setMedioPago,
    aptoMedico,
    setAptoMedico,
    aptoComportamiento,
    setAptoComportamiento,
    enviando,
    handleGuardar,
    club: clubHook,
    setClub,
    disciplina,
    handleCambiarDisciplina,
    rama,
    handleCambiarRama,
    disciplinaId,
    setDisciplinaId,
    opcionesVoleyFiltradas,
    opcionesNewcom,
    opcionesGimnasio,
  } = useModalModificarSocio({ socio, onClose, onSocioActualizado });

  const webcamRef = useRef(null);
  const [camaraEncendida, setCamaraEncendida] = useState(false);

  const funciones = useMemo(
    () => resolverFuncionesModificar(club, plan),
    [club, plan]
  );

  useEffect(() => {
    if (!socio) return;
    if (club?.slug && setClub && clubHook !== club.slug) {
      setClub(club.slug);
    }
  }, [socio, club?.slug, clubHook, setClub]);

  useEffect(() => {
    if (!socio || enviando) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setCamaraEncendida(false);
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [socio, enviando, onClose]);

  const capturarFoto = useCallback(
    (e) => {
      e.preventDefault();
      if (!funciones.fotoCarnet || !webcamRef.current) return;
      const imagenBase64 = webcamRef.current.getScreenshot();
      if (imagenBase64) {
        setFoto(imagenBase64);
        setCamaraEncendida(false);
      }
    },
    [funciones.fotoCarnet, webcamRef, setFoto]
  );

  const handleArchivoAdjunto = (e) => {
    if (!funciones.fotoCarnet) return;
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onloadend = () => {
      setFoto(lector.result);
    };
    lector.readAsDataURL(archivo);
  };

  const descartarFoto = (e) => {
    e.preventDefault();
    if (!funciones.fotoCarnet) return;
    setFoto('');
    setCamaraEncendida(true);
  };

  const handleCerrarSeguro = () => {
    if (enviando) return;
    setCamaraEncendida(false);
    onClose?.();
  };

  if (!socio) return null;

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#2563eb';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || socio.club_nombre || socio.club || 'Institución';

  const estiloTema = {
    '--mod-primary': colorPrimario,
    '--mod-secondary': colorSecundario,
    '--mod-accent': colorAcento,
  };

  const voleyLista = Array.isArray(opcionesVoleyFiltradas) ? opcionesVoleyFiltradas : [];
  const newcomLista = Array.isArray(opcionesNewcom) ? opcionesNewcom : [];
  const gimnasioLista = Array.isArray(opcionesGimnasio) ? opcionesGimnasio : [];

  return (
    <div
      className={styles.backdrop}
      style={estiloTema}
      onClick={handleCerrarSeguro}
      role="dialog"
      aria-modal="true"
      aria-label="Modificación de Socio"
    >
      <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div>
            <div className={styles.headerMeta}>
              {logoClub ? <img src={logoClub} alt="" className={styles.clubLogo} /> : null}
              <span className={styles.clubBadge}>{nombreClub}</span>
              <span className={styles.planBadge}>{funciones.etiqueta}</span>
            </div>
            <h3 className={styles.title}>Modificación de Socio</h3>
            <p className={styles.subtitle}>
              Actualización de ficha y estado (DNI actual: {socio.dni || '---'})
            </p>
          </div>
          <button
            type="button"
            className={styles.btnCerrarTop}
            onClick={handleCerrarSeguro}
            disabled={enviando}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        <div className={styles.formScrollContainer}>
          <div className={styles.rowDoble}>
            <div className={styles.formGroup}>
              <label htmlFor="mod-nombre">Nombre(s)</label>
              <input
                id="mod-nombre"
                type="text"
                className={styles.textInput}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ingrese nombre"
                disabled={enviando}
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="mod-apellido">Apellido(s)</label>
              <input
                id="mod-apellido"
                type="text"
                className={styles.textInput}
                value={apellido}
                onChange={(e) => setApellido(e.target.value)}
                placeholder="Ingrese apellido"
                disabled={enviando}
              />
            </div>
          </div>

          <div className={styles.rowDoble}>
            <div className={styles.formGroup}>
              <label htmlFor="mod-dni">DNI</label>
              <input
                id="mod-dni"
                type="text"
                inputMode="numeric"
                className={styles.textInput}
                value={dni}
                onChange={(e) => setDni(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Número de DNI"
                disabled={enviando}
              />
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="mod-telefono">Teléfono / Celular</label>
              <input
                id="mod-telefono"
                type="text"
                className={styles.textInput}
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="Ej: 2645123456"
                disabled={enviando}
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="mod-email">Correo Electrónico</label>
            <input
              id="mod-email"
              type="email"
              className={styles.textInput}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              disabled={enviando}
            />
          </div>

          {/* Disciplinas y variantes según plan */}
          {funciones.multidisciplina ? (
            <>
              <div className={styles.formGroup}>
                <label htmlFor="mod-disciplina">Disciplina</label>
                <select
                  id="mod-disciplina"
                  className={styles.selectInput}
                  value={disciplina}
                  onChange={(e) => handleCambiarDisciplina(e.target.value)}
                  disabled={enviando}
                >
                  <option value="">-- Sin disciplina --</option>
                  <option value="Vóley">Vóley</option>
                  <option value="Newcom">Newcom</option>
                  <option value="Gimnasio">Gimnasio</option>
                </select>
              </div>

              {disciplina === 'Vóley' && (
                <div className={styles.rowDoble}>
                  <div className={styles.formGroup}>
                    <label htmlFor="mod-rama">Rama</label>
                    <select
                      id="mod-rama"
                      className={styles.selectInput}
                      value={rama}
                      onChange={(e) => handleCambiarRama(e.target.value)}
                      disabled={enviando}
                    >
                      <option value="Masculino">Masculino</option>
                      <option value="Femenino">Femenino</option>
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="mod-cat-voley">Categoría Vóley</label>
                    <select
                      id="mod-cat-voley"
                      className={styles.selectInput}
                      value={disciplinaId}
                      onChange={(e) => setDisciplinaId(Number(e.target.value))}
                      disabled={enviando}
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

              {disciplina === 'Newcom' && (
                <div className={styles.formGroup}>
                  <label htmlFor="mod-cat-newcom">Categoría Newcom</label>
                  <select
                    id="mod-cat-newcom"
                    className={styles.selectInput}
                    value={disciplinaId}
                    onChange={(e) => setDisciplinaId(Number(e.target.value))}
                    disabled={enviando}
                  >
                    <option value="">-- Seleccionar Opción --</option>
                    {newcomLista.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.categoria} (${d.monto})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {disciplina === 'Gimnasio' && (
                <div className={styles.formGroup}>
                  <label htmlFor="mod-plan-gimnasio">Plan Gimnasio</label>
                  <select
                    id="mod-plan-gimnasio"
                    className={styles.selectInput}
                    value={disciplinaId}
                    onChange={(e) => setDisciplinaId(Number(e.target.value))}
                    disabled={enviando}
                  >
                    <option value="">-- Seleccionar Plan --</option>
                    {gimnasioLista.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.plan} (${d.monto})
                      </option>
                    ))}
                  </select>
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

          <div className={styles.formGroup}>
            <label htmlFor="mod-categoria">Categoría de Socio</label>
            <select
              id="mod-categoria"
              className={styles.selectInput}
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              disabled={enviando}
            >
              <option value="GENERAL">General / Activo</option>
              <option value="CADETE">Cadete</option>
              <option value="VITALICIO">Vitalicio</option>
              <option value="MENOR">Menor</option>
            </select>
          </div>

          {/* Foto de carnet condicionada por plan */}
          <div className={styles.formGroup}>
            <label>Fotografía de Identidad para Carnet</label>

            {funciones.fotoCarnet ? (
              <div className={styles.fotoBox}>
                {camaraEncendida && !foto && (
                  <div className={styles.camaraWrap}>
                    <Webcam
                      audio={false}
                      ref={webcamRef}
                      screenshotFormat="image/jpeg"
                      videoConstraints={{ width: 300, height: 300, facingMode: 'user' }}
                      className={styles.webcamPreview}
                    />
                    <button
                      type="button"
                      onClick={capturarFoto}
                      className={styles.btnCapturar}
                    >
                      Capturar fotografía
                    </button>
                  </div>
                )}

                {foto && (
                  <div className={styles.fotoPreviewWrap}>
                    <img
                      src={foto}
                      alt="Previsualización carnet"
                      className={styles.fotoAvatar}
                    />
                    <p className={styles.fotoOkTexto}>Fotografía cargada correctamente</p>
                    <button
                      type="button"
                      onClick={descartarFoto}
                      className={styles.btnDescartarFoto}
                    >
                      Cambiar / Repetir foto
                    </button>
                  </div>
                )}

                {!camaraEncendida && !foto && (
                  <div className={styles.fotoVaciaWrap}>
                    <button
                      type="button"
                      onClick={() => setCamaraEncendida(true)}
                      className={styles.btnCamara}
                    >
                      Activar webcam
                    </button>

                    <label className={styles.btnArchivoLabel}>
                      Adjuntar imagen desde el equipo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleArchivoAdjunto}
                        className={styles.inputArchivoOculto}
                      />
                    </label>
                  </div>
                )}
              </div>
            ) : (
              <div className={styles.avisoPlan}>
                <span>
                  La foto de carnet y carga en almacenamiento requiere{' '}
                  <strong>Plan Intermedio</strong> o superior.
                </span>
              </div>
            )}
          </div>

          <div className={styles.rowDoble}>
            <div className={styles.formGroup}>
              <label htmlFor="mod-estado">Estado de la Cuota</label>
              <select
                id="mod-estado"
                className={styles.selectInput}
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                disabled={enviando}
              >
                <option value="HABILITADO">Al día (Habilitado)</option>
                <option value="SUSPENDIDO">Suspendido</option>
                <option value="DENEGADO">Cuota Vencida (Denegado)</option>
              </select>
            </div>

            <div className={styles.formGroup}>
              <label htmlFor="mod-medio">Medio de Pago</label>
              <select
                id="mod-medio"
                className={styles.selectInput}
                value={medioPago}
                onChange={(e) => setMedioPago(e.target.value)}
                disabled={enviando}
              >
                <option value="EFECTIVO">Efectivo (Oficina)</option>
                {funciones.codigo !== 'BASICO' && (
                  <option value="TRANSFERENCIA">Transferencia Bancaria</option>
                )}
              </select>
            </div>
          </div>

          {funciones.controlAptos && (
            <div className={styles.rowDoble}>
              <div className={styles.formGroup}>
                <label htmlFor="mod-apto-medico">Apto Médico</label>
                <select
                  id="mod-apto-medico"
                  className={styles.selectInput}
                  value={aptoMedico ? 'true' : 'false'}
                  onChange={(e) => setAptoMedico(e.target.value === 'true')}
                  disabled={enviando}
                >
                  <option value="false">Pendiente</option>
                  <option value="true">Presentado</option>
                </select>
              </div>

              <div className={styles.formGroup}>
                <label htmlFor="mod-apto-convivencia">Firma de Convivencia</label>
                <select
                  id="mod-apto-convivencia"
                  className={styles.selectInput}
                  value={aptoComportamiento ? 'true' : 'false'}
                  onChange={(e) => setAptoComportamiento(e.target.value === 'true')}
                  disabled={enviando}
                >
                  <option value="false">Pendiente</option>
                  <option value="true">Firmado</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.btnCancelar}
            onClick={handleCerrarSeguro}
            disabled={enviando}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.btnGuardar}
            onClick={handleGuardar}
            disabled={enviando}
          >
            {enviando ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </div>
    </div>
  );
}