import React from 'react';
import styles from './cardSocio.module.css';

const CardSocio = ({ isOpen, onClose, socio }) => {
  if (!isOpen || !socio) return null;

  // Función para determinar el estilo CSS del Badge de estado
  const getEstadoClass = (estado) => {
    switch (estado?.toUpperCase()) {
      case 'AL DÍA':
      case 'AL DIA':
      case 'HABILITADO':
        return styles.estadoAlDia;
      case 'VENCIDO':
      case 'DENEGADO': // 🌟 Agregado: Mapeamos DENEGADO al estilo vencido/alerta
        return styles.estadoVencido;
      case 'SUSPENDIDO':
        return styles.estadoSuspendido;
      default:
        return styles.estadoDefault;
    }
  };

  const formatearFecha = (fechaStr) => {
    if (!fechaStr) return 'Sin fecha';
    return fechaStr.split('T')[0];
  };

  // Evaluamos de manera segura si el socio cumple con todo de forma nativa
  const tieneAptoMedico = socio.apto_medico === true || socio.aptoMedico === true;
  const tieneAptoComportamiento = socio.apto_comportamiento === true || socio.aptoComportamiento === true;

  return (
    <div className={styles.overlay}>
      <div className={styles.container}>
        
        {/* Encabezado con Foto y Nombre */}
        <div className={styles.header}>
          <div className={styles.headerFlex}>
            
            {/* 📷 Renderizado de la Foto de Perfil */}
            {socio.foto_url || socio.fotoUrl ? (
              <img 
                src={socio.foto_url || socio.fotoUrl} 
                alt={`Foto de ${socio.nombre_apellido || socio.nombre}`} 
                className={styles.avatar} 
              />
            ) : (
              <div className={styles.avatarPlaceholder}>👤</div>
            )}

            <div className={styles.headerInfo}>
              {/* 🌟 CORREGIDO: Ahora busca estado_dinamico primero */}
              <span className={`${styles.badgeEstado} ${getEstadoClass(socio.estado_dinamico || socio.estado)}`}>
                {socio.estado_dinamico || socio.estado || 'INACTIVO'}
              </span>
              
              {/* 🌟 CORREGIDO: Ahora renderiza nombre_apellido completo */}
              <h3>{socio.nombre_apellido || socio.nombre || 'Sin Nombre'}</h3>
              
              {/* 🔢 Número de Socio */}
              <p>Nº de Socio: <span className={styles.numeroSocioDestacado}>{socio.numero_socio || socio.numeroSocio || '---'}</span></p>
            </div>
          </div>
          
          <button onClick={onClose} className={styles.closeButton}>
            ✕
          </button>
        </div>

        {/* Cuerpo de información */}
        <div className={styles.body}>
          
          {/* Contacto */}
          <div>
            <h4 className={styles.sectionTitle}>Datos de Contacto</h4>
            <div className={styles.infoBox}>
              {/* 🌟 CORREGIDO: Mapeado a la propiedad mail del backend */}
              <p><span>✉️ Email:</span> {socio.mail || socio.email || 'No registrado'}</p>
              <p><span>📞 Teléfono:</span> {socio.telefono || 'No registrado'}</p>
            </div>
          </div>

          {/* Membresía (Club y Disciplina) */}
          <div>
            <h4 className={styles.sectionTitle}>Membresía y Deportes</h4>
            <div className={styles.infoBox}>
              <p><span>🏛️ Club:</span> {socio.club || 'No asignado'}</p>
              <p><span>🥋 Disciplina:</span> {socio.disciplina || 'Ninguna'}</p>
              <p><span>🏋️‍♂️ Plan Activo:</span> {socio.plan_gimnasio || socio.planGimnasio || 'Ninguno'}</p>
              <p>
                <span>📅 Vencimiento:</span>{' '}
                <span className={styles.fechaDestacada}>
                  {formatearFecha(socio.fecha_vencimiento || socio.fechaVencimiento)}
                </span>
              </p>
            </div>
          </div>

          {/* Requisitos de Admisión */}
          <div>
            <h4 className={styles.sectionTitle}>Requisitos de Admisión</h4>
            <div className={styles.gridRequisitos}>
              
              {/* 🌟 CORREGIDO: Evaluación estricta de apto_medico booleano */}
              <div className={`${styles.badgeRequisito} ${tieneAptoMedico ? styles.reqValido : styles.reqPendiente}`}>
                <p className={styles.reqTitulo}>Apto Médico</p>
                <p className={styles.reqEstado}>
                  {tieneAptoMedico ? '✅ Presentado' : '❌ Pendiente'}
                </p>
              </div>

              {/* 🌟 CORREGIDO: Evaluación estricta de apto_comportamiento booleano */}
              <div className={`${styles.badgeRequisito} ${tieneAptoComportamiento ? styles.reqValido : styles.reqPendiente}`}>
                <p className={styles.reqTitulo}>Firma Convivencia</p>
                <p className={styles.reqEstado}>
                  {tieneAptoComportamiento ? '✅ Firmado' : '❌ Pendiente'}
                </p>
              </div>

            </div>
          </div>

        </div>

        {/* Botón Inferior */}
        <div className={styles.footer}>
          <button onClick={onClose} className={styles.closeBtnSecondary}>
            Cerrar Ventana
          </button>
        </div>

      </div>
    </div>
  );
};

export default CardSocio;