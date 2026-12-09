import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Navbar from '../components/navBar/navBar';
import ModalCobrarCuota from '../components/ModalCobrarCuota/ModalCobrarCuota';
import PanelUsuario from '../components/panelUsuario/panelUsuario';
import styles from './Dashboard.module.css';

function obtenerClubGuardado() {
  try {
    const raw =
      localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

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

function resolverPermisosDashboard(club = {}, planProp = null) {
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

  let ingresosEnVivo = codigo === 'INTERMEDIO' || codigo === 'AVANZADO';
  let finanzas = codigo === 'INTERMEDIO' || codigo === 'AVANZADO';
  let cobroCuotas = true;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    if (set.has('ingresos_vivo') || set.has('control_acceso')) {
      ingresosEnVivo = true;
    }
    if (set.has('finanzas') || set.has('cobros')) {
      finanzas = true;
    }
    if (set.has('cobro_cuotas') || set.has('cuotas')) {
      cobroCuotas = true;
    }
  } else if (custom && typeof custom === 'object') {
    if (custom.ingresosVivo !== undefined || custom.ingresos_vivo !== undefined) {
      ingresosEnVivo = Boolean(custom.ingresosVivo ?? custom.ingresos_vivo);
    }
    if (custom.finanzas !== undefined || custom.cobros !== undefined) {
      finanzas = Boolean(custom.finanzas ?? custom.cobros);
    }
    if (custom.cobroCuotas !== undefined || custom.cobro_cuotas !== undefined) {
      cobroCuotas = Boolean(custom.cobroCuotas ?? custom.cobro_cuotas);
    }
  }

  return {
    codigo,
    etiqueta: etiquetas[codigo] || 'Plan Avanzado',
    ingresosEnVivo,
    finanzas,
    cobroCuotas,
  };
}

function formatearMoneda(valor) {
  return `$${Number(valor || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

export default function Dashboard({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const navigate = useNavigate();
  const [modalCobrarAbierto, setModalCobrarAbierto] = useState(false);
  const [metricas, setMetricas] = useState(null);
  const [ingresos, setIngresos] = useState([]);
  const [errorCarga, setErrorCarga] = useState(null);

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const permiso = useMemo(
    () => resolverPermisosDashboard(club, planProp),
    [club, planProp]
  );

  const apiUrl =
    club?.apiUrl ||
    club?.api_url ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const cargarDatos = useCallback(async () => {
    const token = localStorage.getItem('token') || '';
    const hoy = new Date();
    const query = new URLSearchParams({
      mes: String(hoy.getMonth() + 1),
      anio: String(hoy.getFullYear()),
    });
    if (club?.slug) {
      query.set('club', club.slug);
    }

    const paramsTotal = `?${query.toString()}`;
    const paramsHoy = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';
    const headers = token ? { Authorization: `Bearer ${token}` } : {};

    try {
      const peticionTotal = fetch(`${apiUrl}/finanzas/total${paramsTotal}`, {
        headers,
      });

      const peticionIngresos = permiso.ingresosEnVivo
        ? fetch(`${apiUrl}/ingresos/hoy${paramsHoy}`, { headers })
        : Promise.resolve(null);

      const [resTotal, resIngresos] = await Promise.all([
        peticionTotal,
        peticionIngresos,
      ]);

      if (resTotal?.ok) {
        const totalData = await resTotal.json().catch(() => null);
        if (totalData) {
          const slugClave = club?.slug ? String(club.slug).toLowerCase() : null;
          const normalizado =
            slugClave && totalData[slugClave] ? totalData[slugClave] : totalData;
          setMetricas(normalizado);
        }
      }

      if (resIngresos?.ok) {
        const hoyData = await resIngresos.json().catch(() => ({}));
        setIngresos(Array.isArray(hoyData?.ingresos) ? hoyData.ingresos : []);
      }

      setErrorCarga(null);
    } catch (err) {
      console.error('Error cargando dashboard:', err);
      setErrorCarga('No se pudieron actualizar las métricas en tiempo real.');
    }
  }, [apiUrl, club?.slug, permiso.ingresosEnVivo]);

  useEffect(() => {
    cargarDatos();
    const intervalo = setInterval(cargarDatos, 10000);
    return () => clearInterval(intervalo);
  }, [cargarDatos]);

  const getIniciales = (nombre) => {
    if (!nombre) return '?';
    return String(nombre)
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  };

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const nombreClub = club.nombre || 'Institución';

  const estiloDashboard = {
    '--dash-primary': colorPrimario,
    '--dash-secondary': colorSecundario,
    '--dash-accent': colorAcento,
  };

  const cantidadDeudores =
    metricas != null
      ? metricas.cantidad_socios_con_deuda ??
        metricas.socios_con_deuda ??
        (metricas.suspendidos ?? 0) + (metricas.denegados ?? 0)
      : null;

  const montoAdeudado = Number(
    metricas?.monto_total_adeudado ??
      metricas?.total_adeudado ??
      metricas?.deuda_total ??
      0
  );

  const recaudadoMes = Number(
    metricas?.total_cobrado_mes ??
      metricas?.ingresos_mes ??
      metricas?.ingresos ??
      metricas?.total_ingresos ??
      0
  );

  const balanceNetoMes = Number(
    metricas?.balance_neto_mes ??
      metricas?.balance_neto ??
      metricas?.balance ??
      recaudadoMes - Number(metricas?.egresos_mes ?? metricas?.egresos ?? 0)
  );

  const tarjetasMetricas = [
    {
      label: 'Total socios',
      value: metricas?.total_socios ?? '—',
      sub: metricas != null ? `${metricas?.habilitados ?? 0} al día` : null,
      accent: colorPrimario,
    },
    {
      label: 'Socios con deuda',
      value: cantidadDeudores ?? '—',
      sub:
        metricas != null
          ? `Adeudado: ${formatearMoneda(montoAdeudado)}`
          : null,
      accent: '#dc2626',
      onClick: permiso.finanzas ? () => navigate('/finanzas') : undefined,
    },
    {
      label: 'Recaudado en el mes',
      value: metricas != null ? formatearMoneda(recaudadoMes) : '—',
      sub:
        metricas != null
          ? `Neto: ${formatearMoneda(balanceNetoMes)}`
          : null,
      accent: '#16a34a',
      onClick: permiso.finanzas ? () => navigate('/finanzas') : undefined,
    },
    {
      label: 'Ingresos hoy',
      value: permiso.ingresosEnVivo ? ingresos.length : '—',
      sub: permiso.ingresosEnVivo ? 'Accesos registrados' : 'Plan Intermedio+',
      accent: colorAcento,
    },
  ];

  return (
    <div className={styles.page} style={estiloDashboard}>
      <Navbar
        club={club}
        plan={permiso.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <PanelUsuario
        club={club}
        plan={permiso.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <div className={styles.subHeader}>
        <div>
          <h2 className={styles.tituloClub}>{nombreClub}</h2>
          <p className={styles.subtitulo}>Resumen operativo y movimientos del día</p>
        </div>
        <span className={styles.planTag}>{permiso.etiqueta}</span>
      </div>

      {errorCarga && (
        <div className={styles.avisoError} role="status">
          {errorCarga}
        </div>
      )}

      <div className={styles.metricsGrid}>
        {tarjetasMetricas.map((m, i) => (
          <div
            key={i}
            className={styles.metricCard}
            onClick={m.onClick}
            style={m.onClick ? { cursor: 'pointer' } : undefined}
            title={m.onClick ? 'Ver detalle en Finanzas' : undefined}
          >
            <div className={styles.metricLabel}>{m.label}</div>
            <div className={styles.metricValue} style={{ color: m.accent }}>
              {m.value}
            </div>
            {m.sub && (
              <div
                style={{
                  fontSize: '0.78rem',
                  color: '#64748b',
                  marginTop: '4px',
                  fontWeight: 600,
                }}
              >
                {m.sub}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className={styles.mainGrid}>
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <span className={styles.cardTitle}>Cobrar cuota</span>
          </div>
          <div className={styles.cobroBody}>
            <div className={styles.cobroIcono} aria-hidden="true">
              $
            </div>
            <div className={styles.cobroTextos}>
              <div className={styles.cobroTitulo}>Registrar pago de cuota</div>
              <div className={styles.cobroSubtitulo}>
                Buscá al socio por DNI para registrar el pago y actualizar su estado
              </div>
            </div>

            {permiso.cobroCuotas ? (
              <button
                type="button"
                className={styles.btnCobrar}
                onClick={() => setModalCobrarAbierto(true)}
              >
                Cobrar cuota
              </button>
            ) : (
              <div className={styles.bloqueoInline}>
                <span>El cobro de cuotas está deshabilitado en {permiso.etiqueta}.</span>
                {typeof onSolicitarUpgrade === 'function' && (
                  <button
                    type="button"
                    className={styles.btnUpgrade}
                    onClick={() => onSolicitarUpgrade(permiso.codigo, 'cobro_cuotas')}
                  >
                    Mejorar plan
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeaderRow}>
            <span className={styles.cardTitle}>Ingresos en vivo</span>
            {permiso.ingresosEnVivo && (
              <span className={styles.liveBadge}>
                <span className={styles.liveDot} />
                En vivo
              </span>
            )}
          </div>

          <div className={styles.liveBody}>
            {!permiso.ingresosEnVivo ? (
              <div className={styles.bloqueoVivo}>
                <p className={styles.bloqueoTexto}>
                  El monitor de ingresos en vivo requiere{' '}
                  <strong>Plan Intermedio</strong> o superior.
                </p>
                {typeof onSolicitarUpgrade === 'function' && (
                  <button
                    type="button"
                    className={styles.btnUpgrade}
                    onClick={() => onSolicitarUpgrade(permiso.codigo, 'ingresos_vivo')}
                  >
                    Mejorar plan
                  </button>
                )}
              </div>
            ) : ingresos.length === 0 ? (
              <div className={styles.vacioTexto}>
                Sin ingresos registrados hoy
              </div>
            ) : (
              ingresos.map((ingreso, i) => {
                const permitido = ingreso.resultado === 'permitido';
                return (
                  <div key={ingreso.id ?? i} className={styles.ingresoRow}>
                    <div
                      className={`${styles.avatar} ${
                        permitido ? styles.avatarOk : styles.avatarDenegado
                      }`}
                    >
                      {getIniciales(ingreso.nombre)}
                    </div>
                    <div className={styles.ingresoInfo}>
                      <div className={styles.ingresoNombre}>{ingreso.nombre}</div>
                      <div className={styles.ingresoDetalle}>
                        {permitido
                          ? ingreso.club || nombreClub
                          : ingreso.motivo || 'Acceso denegado'}
                      </div>
                    </div>
                    <div className={styles.ingresoHoraCol}>
                      <span className={styles.ingresoHora}>
                        {ingreso.fecha_hora
                          ? new Date(ingreso.fecha_hora).toLocaleTimeString('es-AR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '--:--'}
                      </span>
                      <span
                        className={`${styles.statusDot} ${
                          permitido ? styles.dotOk : styles.dotDenegado
                        }`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <ModalCobrarCuota
        isOpen={modalCobrarAbierto}
        onClose={() => setModalCobrarAbierto(false)}
        onPagoRegistrado={() => {
          cargarDatos();
        }}
        club={club}
        plan={permiso.codigo}
      />
    </div>
  );
}