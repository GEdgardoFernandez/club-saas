import { useEffect, useMemo } from 'react';
import styles from './ModalConfirmarEliminar.module.css';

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

function resolverPermisoEliminar(club = {}, planProp = null) {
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

  let permitido = codigo === 'AVANZADO';

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    if (set.has('eliminar_socio') || set.has('socios_baja')) {
      permitido = true;
    }
  } else if (custom && typeof custom === 'object') {
    if (custom.eliminarSocio !== undefined || custom.eliminar_socio !== undefined) {
      permitido = Boolean(custom.eliminarSocio ?? custom.eliminar_socio);
    }
  }

  return {
    codigo,
    etiqueta: etiquetas[codigo] || 'Plan Avanzado',
    permitido,
  };
}

export default function ModalConfirmarEliminar({
  socio,
  club = {},
  plan = null,
  onCancelar,
  onConfirmar,
  eliminando,
  onSolicitarUpgrade,
}) {
  const permiso = useMemo(() => resolverPermisoEliminar(club, plan), [club, plan]);

  useEffect(() => {
    if (!socio || eliminando) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onCancelar?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [socio, eliminando, onCancelar]);

  if (!socio) return null;

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#dc2626';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || '';

  const estiloTema = {
    '--del-primary': colorPrimario,
    '--del-secondary': colorSecundario,
    '--del-accent': colorAcento,
  };

  const handleOverlayClick = () => {
    if (!eliminando) {
      onCancelar?.();
    }
  };

  return (
    <div
      className={styles.overlay}
      style={estiloTema}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar eliminación de socio"
    >
      <div className={styles.tarjeta} onClick={(e) => e.stopPropagation()}>
        <div className={styles.topBar} />

        {(nombreClub || logoClub) && (
          <div className={styles.clubHeader}>
            {logoClub ? <img src={logoClub} alt="" className={styles.clubLogo} /> : null}
            <span className={styles.clubNombre}>{nombreClub || 'Institución'}</span>
            <span className={styles.planBadge}>{permiso.etiqueta}</span>
          </div>
        )}

        <div className={styles.icono} aria-hidden="true">
          !
        </div>

        <h3 className={styles.titulo}>¿Eliminar este socio?</h3>
        <p className={styles.texto}>
          Estás por eliminar a <strong>{socio.nombre_apellido || socio.nombre || 'este socio'}</strong>
          {socio.numero_socio ? <> (N° {socio.numero_socio})</> : null}. Esta acción no se
          puede deshacer y también se eliminarán sus cuotas e ingresos registrados[cite: 22].
        </p>

        {!permiso.permitido && (
          <div className={styles.avisoBloqueo}>
            <span>
              La eliminación definitiva de socios requiere <strong>Plan Avanzado</strong> (actual:{' '}
              {permiso.etiqueta}).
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

        <div className={styles.acciones}>
          <button
            type="button"
            className={styles.btnCancelar}
            onClick={onCancelar}
            disabled={eliminando}
          >
            Cancelar
          </button>
          <button
            type="button"
            className={styles.btnEliminar}
            onClick={onConfirmar}
            disabled={eliminando || !permiso.permitido}
            title={
              permiso.permitido
                ? 'Confirmar eliminación permanente'
                : 'Función restringida por el plan actual del club'
            }
          >
            {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
          </button>
        </div>
      </div>
    </div>
  );
}