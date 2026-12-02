import styles from './ModalConfirmarEliminar.module.css';

export default function ModalConfirmarEliminar({ socio, onCancelar, onConfirmar, eliminando }) {
  if (!socio) return null;

  return (
    <div className={styles.overlay} onClick={onCancelar}>
      <div className={styles.tarjeta} onClick={(e) => e.stopPropagation()}>
        <div className={styles.icono}>⚠️</div>

        <h3 className={styles.titulo}>¿Eliminar este socio?</h3>
        <p className={styles.texto}>
          Estás por eliminar a <strong>{socio.nombre_apellido || 'este socio'}</strong>
          {socio.numero_socio && <> (N° {socio.numero_socio})</>}.
          Esta acción no se puede deshacer y también se van a borrar sus cuotas e ingresos registrados.
        </p>

        <div className={styles.acciones}>
          <button
            className={styles.btnCancelar}
            onClick={onCancelar}
            disabled={eliminando}
          >
            Cancelar
          </button>
          <button
            className={styles.btnEliminar}
            onClick={onConfirmar}
            disabled={eliminando}
          >
            {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
          </button>
        </div>
      </div>
    </div>
  );
}
