import React, { useEffect } from 'react';
import styles from './cardSocio.module.css';

const TEMA_CARD_SOCIO = {
  colorPrimario: '#0284c7',
  colorSecundario: '#0f172a',
  logoUrl: '',
  nombre: '',
};

const obtenerIniciales = (nombre = '') => {
  const partes = String(nombre).trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return 'SO';
  return partes.slice(0, 2).map((p) => p[0].toUpperCase()).join('');
};

const CardSocio = ({ isOpen, onClose, socio, club = {} }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !socio) return null;

  const colorPrimario =
    club.colorPrimario || club.color_primario || TEMA_CARD_SOCIO.colorPrimario;
  const colorSecundario =
    club.colorSecundario || club.color_secundario || TEMA_CARD_SOCIO.colorSecundario;
  const logoClub = club.logoUrl || club.logo_url || TEMA_CARD_SOCIO.logoUrl;
  const nombreClub =
    club.nombre || socio.club_nombre || socio.club || TEMA_CARD_SOCIO.nombre;

  const estiloTema = {
    '--card-primary': colorPrimario,
    '--card-secondary': colorSecundario,
  };

  const estadoActual = socio.estado_dinamico || socio.estado || 'INACTIVO';

  const getEstadoClass = (estado) => {
    switch (String(estado || '').toUpperCase()) {
      case 'AL DÍA':
      case 'AL DIA':
      case 'HABILITADO':
        return styles.estadoAlDia;
      case 'VENCIDO':
      case 'DENEGADO':
        return styles.estadoVencido;
      case 'SUSPENDIDO':
        return styles.estadoSuspendido;
      default:
        return styles.estadoDefault;
    }
  };

  const formatearFecha = (fechaStr) => {
    if (!fechaStr) return 'Sin fecha';
    return String(fechaStr).split('T')[0];
  };

  const nombreSocio = socio.nombre_apellido || socio.nombre || 'Sin Nombre';
  const fotoSrc =
    socio.foto_url_firmada || socio.foto_url || socio.fotoUrl || '';
  const numeroSocio =
    socio.numero_socio || socio.numeroSocio || '---';
  const tieneAptoMedico = Boolean(socio.apto_medico ?? socio.aptoMedico);
  const tieneAptoComportamiento = Boolean(
    socio.apto_comportamiento ?? socio.aptoComportamiento
  );

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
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
      aria-label={`Ficha de ${nombreSocio}`}
    >
      <div className={styles.container}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div className={styles.headerFlex}>
            {fotoSrc ? (
              <img
                src={fotoSrc}
                alt={`Foto de ${nombreSocio}`}
                className={styles.avatar}
              />
            ) : (
              <div className={styles.avatarPlaceholder} aria-hidden="true">
                {obtenerIniciales(nombreSocio)}
              </div>
            )}

            <div className={styles.headerInfo}>
              <div className={styles.badgesRow}>
                <span className={`${styles.badgeEstado} ${getEstadoClass(estadoActual)}`}>
                  {estadoActual}
                </span>
                {nombreClub ? (
                  <span className={styles.clubPill}>
                    {logoClub ? (
                      <img src={logoClub} alt="" className={styles.clubMiniLogo} />
                    ) : null}
                    {nombreClub}
                  </span>
                ) : null}
              </div>

              <h3>{nombreSocio}</h3>
              <p>
                Nº de Socio:{' '}
                <span className={styles.numeroSocioDestacado}>{numeroSocio}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={styles.closeButton}
            aria-label="Cerrar ficha del socio"
          >
            ✕
          </button>
        </div>

        <div className={styles.body}>
          <div>
            <h4 className={styles.sectionTitle}>Datos de Contacto</h4>
            <div className={styles.infoBox}>
              <p>
                <span>Email:</span> {socio.email || socio.mail || 'No registrado'}
              </p>
              <p>
                <span>Teléfono:</span> {socio.telefono || 'No registrado'}
              </p>
            </div>
          </div>

          <div>
            <h4 className={styles.sectionTitle}>Membresía y Deportes</h4>
            <div className={styles.infoBox}>
              <p>
                <span>Club:</span> {nombreClub || 'No asignado'}
              </p>
              <p>
                <span>Disciplina:</span> {socio.disciplina || 'Ninguna'}
              </p>
              <p>
                <span>Plan Activo:</span>{' '}
                {socio.plan_gimnasio || socio.planGimnasio || 'Ninguno'}
              </p>
              <p>
                <span>Vencimiento:</span>{' '}
                <span className={styles.fechaDestacada}>
                  {formatearFecha(socio.fecha_vencimiento || socio.fechaVencimiento)}
                </span>
              </p>
            </div>
          </div>

          <div>
            <h4 className={styles.sectionTitle}>Requisitos de Admisión</h4>
            <div className={styles.gridRequisitos}>
              <div
                className={`${styles.badgeRequisito} ${
                  tieneAptoMedico ? styles.reqValido : styles.reqPendiente
                }`}
              >
                <p className={styles.reqTitulo}>Apto Médico</p>
                <p className={styles.reqEstado}>
                  {tieneAptoMedico ? 'Presentado' : 'Pendiente'}
                </p>
              </div>

              <div
                className={`${styles.badgeRequisito} ${
                  tieneAptoComportamiento ? styles.reqValido : styles.reqPendiente
                }`}
              >
                <p className={styles.reqTitulo}>Firma Convivencia</p>
                <p className={styles.reqEstado}>
                  {tieneAptoComportamiento ? 'Firmado' : 'Pendiente'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            onClick={onClose}
            className={styles.closeBtnSecondary}
          >
            Cerrar Ventana
          </button>
        </div>
      </div>
    </div>
  );
};

export default CardSocio;