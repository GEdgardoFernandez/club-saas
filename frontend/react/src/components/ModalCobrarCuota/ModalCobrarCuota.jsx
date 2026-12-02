import styles from './ModalCobrarCuota.module.css';
import useModalCobrarCuota from '../../hooks/useModalCobrarCuota';

export default function ModalCobrarCuota({ isOpen, onClose, onPagoRegistrado }) {
  const {
    dni, setDni,
    socio,
    buscando,
    errorBusqueda,
    formPago,
    handleChangePago,
    buscarSocio,
    handleCobrar,
    enviando,
    resetModal
  } = useModalCobrarCuota(onPagoRegistrado);

  const handleClose = () => {
    resetModal();
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') buscarSocio();
  };

  if (!isOpen) return null;

  const getBadgeEstado = (estado) => {
    if (estado === 'HABILITADO') return { label: 'Al día', clase: styles.badgeOk };
    if (estado === 'SUSPENDIDO') return { label: 'Suspendido', clase: styles.badgeWarn };
    return { label: 'Denegado', clase: styles.badgeDanger };
  };

  const montoValido = formPago.monto && Number(formPago.monto) > 0;

  return (
    <div className={styles.overlay}>
      <div className={styles.container}>

        <div className={styles.header}>
          <div>
            <h3>Cobrar cuota</h3>
            <p className={styles.sub}>Buscá al socio por DNI para registrar el pago</p>
          </div>
          <button onClick={handleClose} className={styles.closeButton} disabled={enviando}>✕</button>
        </div>

        <div className={styles.body}>

          {/* Búsqueda por DNI */}
          <div className={styles.searchGroup}>
            <input
              type="text"
              placeholder="Ingresá el DNI del socio..."
              value={dni}
              onChange={(e) => setDni(e.target.value)}
              onKeyDown={handleKeyDown}
              className={styles.dniInput}
            />
            <button
              onClick={buscarSocio}
              className={styles.btnBuscar}
              disabled={buscando || !dni.trim()}
            >
              {buscando ? 'Buscando...' : 'Buscar'}
            </button>
          </div>

          {/* Error de búsqueda */}
          {errorBusqueda && (
            <div className={styles.errorMsg}>❌ {errorBusqueda}</div>
          )}

          {/* Ficha del socio */}
          {socio && (
            <>
              <div className={styles.socioCard}>
                <div className={styles.socioHeader}>
                  <div className={styles.socioAvatar}>
                    {socio.nombre_apellido?.split(' ').map(n => n[0]).slice(0, 2).join('')}
                  </div>
                  <div className={styles.socioInfo}>
                    <div className={styles.socioNombre}>{socio.nombre_apellido}</div>
                    <div className={styles.socioSub}>{socio.numero_socio} · {socio.club?.toUpperCase()}</div>
                  </div>
                  <span className={`${styles.badge} ${getBadgeEstado(socio.estado_dinamico).clase}`}>
                    {getBadgeEstado(socio.estado_dinamico).label}
                  </span>
                </div>
                <div className={styles.socioDatos}>
                  <div className={styles.dato}>
                    <div className={styles.datoLabel}>DNI</div>
                    <div className={styles.datoValue}>{socio.dni}</div>
                  </div>
                  <div className={styles.dato}>
                    <div className={styles.datoLabel}>Vencimiento actual</div>
                    <div className={styles.datoValue}>{socio.fecha_vencimiento || 'Sin registro'}</div>
                  </div>
                </div>
              </div>

              {/* Formulario de pago */}
              <div className={styles.pagoSection}>
                <p className={styles.sectionTitle}>Registrar pago</p>
                <div className={styles.row}>
                  <div className={styles.formGroup}>
                    <label>Monto</label>
                    <input
                      type="number"
                      name="monto"
                      value={formPago.monto}
                      onChange={handleChangePago}
                      placeholder="Ej: 12000"
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Medio de pago</label>
                    <select name="medio_pago" value={formPago.medio_pago} onChange={handleChangePago}>
                      <option value="EFECTIVO">Efectivo</option>
                      <option value="TRANSFERENCIA">Transferencia</option>
                    </select>
                  </div>
                  <div className={styles.formGroup}>
                    <label>Fecha de pago</label>
                    <input
                      type="date"
                      name="fecha_pago"
                      value={formPago.fecha_pago}
                      onChange={handleChangePago}
                    />
                  </div>
                  <div className={styles.formGroup}>
                    <label>Nueva fecha de vencimiento</label>
                    <input
                      type="date"
                      name="fecha_vencimiento"
                      value={formPago.fecha_vencimiento}
                      onChange={handleChangePago}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

        </div>

        <div className={styles.footer}>
          <button onClick={handleClose} className={styles.btnCancel} disabled={enviando}>
            Cancelar
          </button>
          <button
            onClick={handleCobrar}
            className={styles.btnSubmit}
            disabled={!socio || !montoValido || enviando}
          >
            {enviando ? 'Registrando...' : 'Confirmar cobro'}
          </button>
        </div>

      </div>
    </div>
  );
}