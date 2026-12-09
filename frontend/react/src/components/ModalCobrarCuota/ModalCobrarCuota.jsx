import { useEffect, useMemo } from 'react';
import styles from './ModalCobrarCuota.module.css';
import useModalCobrarCuota from '../../hooks/useModalCobrarCuota';

const PERMISOS_COBRO_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    mediosPago: ['EFECTIVO'],
    cobroOnline: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    mediosPago: ['EFECTIVO', 'TRANSFERENCIA'],
    cobroOnline: false,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    mediosPago: ['EFECTIVO', 'TRANSFERENCIA', 'MERCADO_PAGO'],
    cobroOnline: true,
  },
};

function normalizarClavePlan(planRaw) {
  const clave = String(planRaw || 'BASICO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function resolverFuncionesCobro(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'BASICO'
  );
  const base = PERMISOS_COBRO_POR_PLAN[codigo] || PERMISOS_COBRO_POR_PLAN.BASICO;

  const custom =
    club.funciones_plan ||
    club.funcionesPlan ||
    club.features ||
    club.permisos_plan ||
    null;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    const medios = new Set(base.mediosPago);
    if (set.has('transferencia')) medios.add('TRANSFERENCIA');
    if (set.has('mercado_pago') || set.has('mercadopago') || set.has('cobro_online')) {
      medios.add('MERCADO_PAGO');
    }
    return {
      codigo,
      etiqueta: base.etiqueta,
      mediosPago: Array.from(medios),
      cobroOnline:
        set.has('mercado_pago') ||
        set.has('mercadopago') ||
        set.has('cobro_online') ||
        base.cobroOnline,
    };
  }

  if (custom && typeof custom === 'object') {
    const habilitaOnline = Boolean(
      custom.cobroOnline ??
        custom.cobro_online ??
        custom.mercadoPago ??
        custom.mercado_pago ??
        base.cobroOnline
    );
    const medios = new Set(base.mediosPago);
    if (custom.transferencia !== false && codigo !== 'BASICO') {
      medios.add('TRANSFERENCIA');
    }
    if (habilitaOnline) {
      medios.add('MERCADO_PAGO');
    }
    return {
      codigo,
      etiqueta: base.etiqueta,
      mediosPago: Array.from(medios),
      cobroOnline: habilitaOnline,
    };
  }

  return {
    codigo,
    ...base,
  };
}

function formatearNombreClub(club, socio) {
  if (club?.nombre) return club.nombre;
  if (socio?.club_nombre) return socio.club_nombre;
  if (socio?.club && typeof socio.club === 'object') {
    return socio.club.nombre || 'Institución';
  }
  if (typeof socio?.club === 'string' && socio.club.trim()) {
    return socio.club.trim();
  }
  return 'Institución';
}

export default function ModalCobrarCuota({
  isOpen,
  dniInicial = '',
  onClose,
  onPagoRegistrado,
  club = {},
  plan = null,
  onSolicitarUpgrade,
}) {
  const funciones = useMemo(
    () => resolverFuncionesCobro(club, plan),
    [club, plan]
  );

  const {
    dni,
    setDni,
    socio,
    buscando,
    errorBusqueda,
    errorPago,
    formPago,
    esCategoriaExenta,
    handleChangePago,
    buscarSocio,
    handleCobrar,
    enviando,
    resetModal,
  } = useModalCobrarCuota(onPagoRegistrado, {
    club,
    plan: funciones.codigo,
  });

  useEffect(() => {
    if (!isOpen || enviando) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        resetModal();
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, enviando, resetModal, onClose]);

  useEffect(() => {
    if (isOpen && dniInicial && (typeof dniInicial === 'string' || typeof dniInicial === 'number')) {
      buscarSocio(String(dniInicial));
    }
  }, [isOpen, dniInicial, buscarSocio]);

  if (!isOpen) return null;

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = formatearNombreClub(club, socio);

  const estiloTema = {
    '--cobro-primary': colorPrimario,
    '--cobro-secondary': colorSecundario,
    '--cobro-accent': colorAcento,
  };

  const handleClose = () => {
    if (enviando) return;
    resetModal();
    onClose?.();
  };

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) {
      handleClose();
    }
  };

  const handleBuscarKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      buscarSocio();
    }
  };

  const getBadgeEstado = (estado) => {
    const val = String(estado || '').toUpperCase();
    if (val === 'HABILITADO' || val === 'AL DÍA' || val === 'AL DIA') {
      return { label: 'Al día', clase: styles.badgeOk };
    }
    if (val === 'SUSPENDIDO') {
      return { label: 'Suspendido', clase: styles.badgeWarn };
    }
    return { label: 'Denegado', clase: styles.badgeDanger };
  };

  const montoValido =
    formPago?.monto !== '' &&
    !Number.isNaN(Number(formPago.monto)) &&
    Number(formPago.monto) >= 0;
  const medioActual = formPago?.medio_pago || 'EFECTIVO';
  const medioPermitido = funciones.mediosPago.includes(medioActual);

  const etiquetasMedio = {
    EFECTIVO: 'Efectivo',
    TRANSFERENCIA: 'Transferencia',
    MERCADO_PAGO: 'Mercado Pago',
  };

  const inicialesSocio = (socio?.nombre_apellido || socio?.nombre || 'SO')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0].toUpperCase())
    .join('');

  const detalleActividad = socio?.disciplina
    ? `${socio.disciplina}${socio.categoria ? ` — ${socio.categoria}` : ''}`
    : 'Sin disciplina';

  return (
    <div
      className={styles.overlay}
      style={estiloTema}
      onClick={handleOverlayClick}
      role="dialog"
      aria-modal="true"
      aria-label="Cobrar cuota"
    >
      <div className={styles.container}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div>
            <div className={styles.headerMeta}>
              {logoClub ? (
                <img src={logoClub} alt="" className={styles.clubLogo} />
              ) : null}
              <span className={styles.clubTag}>{nombreClub}</span>
              <span className={styles.planTag}>{funciones.etiqueta}</span>
            </div>
            <h3>Cobrar cuota</h3>
            <p className={styles.sub}>Buscá al socio por DNI para registrar el pago</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className={styles.closeButton}
            disabled={enviando}
            aria-label="Cerrar modal"
          >
            ✕
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.searchGroup}>
            <input
              type="text"
              inputMode="numeric"
              placeholder="Ingresá el DNI del socio..."
              value={dni}
              onChange={(e) => setDni(e.target.value)}
              onKeyDown={handleBuscarKeyDown}
              className={styles.dniInput}
              disabled={buscando || enviando}
            />
            <button
              type="button"
              onClick={() => buscarSocio()}
              className={styles.btnBuscar}
              disabled={buscando || enviando || !dni.trim()}
            >
              {buscando ? 'Buscando...' : 'Buscar'}
            </button>
          </div>

          {errorBusqueda && (
            <div className={styles.errorMsg} role="alert">
              {errorBusqueda}
            </div>
          )}

          {socio && (
            <>
              <div className={styles.socioCard}>
                <div className={styles.socioHeader}>
                  <div className={styles.socioAvatar} aria-hidden="true">
                    {inicialesSocio}
                  </div>
                  <div className={styles.socioInfo}>
                    <div className={styles.socioNombre}>
                      {socio.nombre_apellido || socio.nombre || 'Sin nombre'}
                    </div>
                    <div className={styles.socioSub}>
                      {socio.numero_socio || 'S/N'} · {detalleActividad}
                    </div>
                  </div>
                  <span
                    className={`${styles.badge} ${
                      getBadgeEstado(socio.estado_dinamico || socio.estado).clase
                    }`}
                  >
                    {getBadgeEstado(socio.estado_dinamico || socio.estado).label}
                  </span>
                </div>

                <div className={styles.socioDatos}>
                  <div className={styles.dato}>
                    <div className={styles.datoLabel}>DNI</div>
                    <div className={styles.datoValue}>{socio.dni || '---'}</div>
                  </div>
                  <div className={styles.dato}>
                    <div className={styles.datoLabel}>Vencimiento actual</div>
                    <div className={styles.datoValue}>
                      {socio.fecha_vencimiento || 'Sin registro'}
                    </div>
                  </div>
                  {socio.cuota_pendiente && (
                    <div className={styles.dato}>
                      <div className={styles.datoLabel}>Cuota pendiente</div>
                      <div className={styles.datoValue}>
                        ${Number(socio.cuota_pendiente.monto).toLocaleString('es-AR')} (
                        {socio.cuota_pendiente.tipo_cuota})
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {esCategoriaExenta && (
                <div className={styles.avisoPlan} role="status">
                  <span>
                    La categoría <strong>{socio.categoria || 'asignada'}</strong> tiene arancel{' '}
                    <strong>$0 (Exenta de cuota mensual)</strong>. Podés renovar su vigencia
                    en $0 o ingresar un importe adicional si corresponde.
                  </span>
                </div>
              )}

              <div className={styles.pagoSection}>
                <p className={styles.sectionTitle}>Registrar pago</p>

                {errorPago && (
                  <div className={styles.errorMsg} role="alert">
                    {errorPago}
                  </div>
                )}

                <div className={styles.row}>
                  <div className={styles.formGroup}>
                    <label htmlFor="pago-monto">Monto ($)</label>
                    <input
                      id="pago-monto"
                      type="number"
                      min="0"
                      step="any"
                      name="monto"
                      value={formPago.monto}
                      onChange={handleChangePago}
                      placeholder="Ej: 12000"
                      disabled={enviando}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="pago-medio">Medio de pago</label>
                    <select
                      id="pago-medio"
                      name="medio_pago"
                      value={medioPermitido ? medioActual : funciones.mediosPago[0]}
                      onChange={handleChangePago}
                      disabled={enviando}
                    >
                      {funciones.mediosPago.map((medio) => (
                        <option key={medio} value={medio}>
                          {etiquetasMedio[medio] || medio}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="pago-fecha">Fecha de pago</label>
                    <input
                      id="pago-fecha"
                      type="date"
                      name="fecha_pago"
                      value={formPago.fecha_pago}
                      onChange={handleChangePago}
                      disabled={enviando}
                    />
                  </div>

                  <div className={styles.formGroup}>
                    <label htmlFor="pago-vencimiento">Nueva fecha de vencimiento</label>
                    <input
                      id="pago-vencimiento"
                      type="date"
                      name="fecha_vencimiento"
                      value={formPago.fecha_vencimiento}
                      onChange={handleChangePago}
                      disabled={enviando}
                    />
                  </div>
                </div>

                {funciones.codigo === 'BASICO' && (
                  <div className={styles.avisoPlan}>
                    <span>
                      En <strong>Plan Básico</strong> solo está habilitado el cobro en efectivo.
                      Transferencias y cobros digitales requieren planes superiores.
                    </span>
                    {typeof onSolicitarUpgrade === 'function' && (
                      <button
                        type="button"
                        className={styles.btnUpgrade}
                        onClick={() => onSolicitarUpgrade(funciones.codigo)}
                      >
                        Ver planes
                      </button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className={styles.footer}>
          <button
            type="button"
            onClick={handleClose}
            className={styles.btnCancel}
            disabled={enviando}
          >
            Cancelar
          </button>
          <button
            type="button"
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