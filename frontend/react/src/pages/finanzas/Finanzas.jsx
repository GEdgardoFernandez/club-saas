import { useState, useEffect, useMemo, useCallback } from 'react';
import { useFinanzasStore } from '../../store/useFinanzasStore';
import PanelFinanzas from '../../components/finanzas/PanelFinanzas';
import Navbar from '../../components/navBar/navBar';
import ModalCobrarCuota from '../../components/ModalCobrarCuota/ModalCobrarCuota';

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

function resolverPermisoFinanzas(club = {}, planProp = null) {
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
      set.has('finanzas') ||
      set.has('cobros') ||
      set.has('reportes_financieros')
    ) {
      permitido = true;
    }
  } else if (custom && typeof custom === 'object') {
    if (
      custom.finanzas !== undefined ||
      custom.cobros !== undefined ||
      custom.reportesFinancieros !== undefined
    ) {
      permitido = Boolean(
        custom.finanzas ?? custom.cobros ?? custom.reportesFinancieros
      );
    }
  }

  return {
    codigo,
    etiqueta: etiquetas[codigo] || 'Plan Avanzado',
    permitido,
  };
}

export default function Finanzas({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const [modalCobrarAbierto, setModalCobrarAbierto] = useState(false);
  const [dniParaCobrar, setDniParaCobrar] = useState('');

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const permiso = useMemo(
    () => resolverPermisoFinanzas(club, planProp),
    [club, planProp]
  );

  const {
    datosActuales,
    clubSeleccionado,
    setClubSeleccionado,
    mesSeleccionado,
    setMesSeleccionado,
    anioSeleccionado,
    setAnioSeleccionado,
    cargando,
    error,
    detalle,
    cargandoDetalle,
    errorDetalle,
    refrescarTodo,
  } = useFinanzasStore();

  useEffect(() => {
    if (
      club?.slug &&
      typeof setClubSeleccionado === 'function' &&
      clubSeleccionado !== club.slug
    ) {
      setClubSeleccionado(club.slug);
    }
  }, [club?.slug, clubSeleccionado, setClubSeleccionado]);

  const abrirModalCobro = useCallback((dniSocio = '') => {
    setDniParaCobrar(dniSocio ? String(dniSocio).trim() : '');
    setModalCobrarAbierto(true);
  }, []);

  const cerrarModalCobro = useCallback(() => {
    setModalCobrarAbierto(false);
    setDniParaCobrar('');
  }, []);

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const nombreClub = club.nombre || 'Institución';

  const estiloContenedor = {
    backgroundColor: '#f8fafc',
    minHeight: '100vh',
    fontFamily:
      'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    '--fin-primary': colorPrimario,
    '--fin-secondary': colorSecundario,
    '--fin-accent': colorAcento,
  };

  const estiloContenido = {
    padding: '28px 36px',
    maxWidth: '1280px',
    margin: '0 auto',
    boxSizing: 'border-box',
  };

  const estiloEncabezado = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    marginBottom: '24px',
  };

  const estiloAccionesHeader = {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flexWrap: 'wrap',
  };

  const estiloBtnCobrar = {
    backgroundColor: '#16a34a',
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    padding: '10px 18px',
    fontSize: '0.88rem',
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(22, 163, 74, 0.25)',
  };

  const estiloTitulo = {
    color: colorPrimario,
    margin: 0,
    fontSize: '1.5rem',
    fontWeight: 700,
  };

  const estiloSubtitulo = {
    color: '#64748b',
    margin: '4px 0 0',
    fontSize: '0.88rem',
  };

  const estiloBadgePlan = {
    fontSize: '0.75rem',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    color: colorPrimario,
    backgroundColor: '#e2e8f0',
    padding: '5px 12px',
    borderRadius: '999px',
  };

  const estiloCajaEstado = {
    backgroundColor: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '14px',
    padding: '24px',
    color: '#334155',
    boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
  };

  const estiloBloqueo = {
    backgroundColor: '#fffbeb',
    border: '1px solid #fde68a',
    borderRadius: '14px',
    padding: '20px 24px',
    color: '#92400e',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '14px',
  };

  const estiloBtnUpgrade = {
    backgroundColor: colorPrimario,
    color: '#ffffff',
    border: 'none',
    borderRadius: '10px',
    padding: '9px 16px',
    fontSize: '0.85rem',
    fontWeight: 600,
    cursor: 'pointer',
  };

  return (
    <div style={estiloContenedor}>
      <Navbar
        club={club}
        plan={permiso.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <div style={estiloContenido}>
        <div style={estiloEncabezado}>
          <div>
            <h2 style={estiloTitulo}>Finanzas</h2>
            <p style={estiloSubtitulo}>
              Control de ingresos, cuotas y balances de {nombreClub}
            </p>
          </div>

          <div style={estiloAccionesHeader}>
            {permiso.permitido && (
              <button
                type="button"
                style={estiloBtnCobrar}
                onClick={() => abrirModalCobro('')}
              >
                $ Cobrar cuota
              </button>
            )}
            <span style={estiloBadgePlan}>{permiso.etiqueta}</span>
          </div>
        </div>

        {!permiso.permitido ? (
          <div style={estiloBloqueo} role="status">
            <div>
              <strong>Módulo restringido en {permiso.etiqueta}</strong>
              <p style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
                El panel financiero completo está disponible a partir del Plan
                Intermedio.
              </p>
            </div>
            {typeof onSolicitarUpgrade === 'function' && (
              <button
                type="button"
                style={estiloBtnUpgrade}
                onClick={() => onSolicitarUpgrade(permiso.codigo, 'finanzas')}
              >
                Mejorar plan
              </button>
            )}
          </div>
        ) : cargando ? (
          <div style={estiloCajaEstado}>Cargando finanzas...</div>
        ) : error ? (
          <div
            style={{
              ...estiloCajaEstado,
              backgroundColor: '#fef2f2',
              borderColor: '#fecaca',
              color: '#991b1b',
            }}
            role="alert"
          >
            Error: {error}
          </div>
        ) : (
          <PanelFinanzas
            datos={datosActuales}
            club={club}
            plan={permiso.codigo}
            clubSeleccionado={clubSeleccionado}
            setClubSeleccionado={setClubSeleccionado}
            mesSeleccionado={mesSeleccionado}
            setMesSeleccionado={setMesSeleccionado}
            anioSeleccionado={anioSeleccionado}
            setAnioSeleccionado={setAnioSeleccionado}
            detalle={detalle}
            cargandoDetalle={cargandoDetalle}
            errorDetalle={errorDetalle}
            onAbrirCobro={abrirModalCobro}
          />
        )}
      </div>

      <ModalCobrarCuota
        isOpen={modalCobrarAbierto}
        dniInicial={dniParaCobrar}
        onClose={cerrarModalCobro}
        onPagoRegistrado={() => {
          cerrarModalCobro();
          if (typeof refrescarTodo === 'function') {
            refrescarTodo();
          }
        }}
        club={club}
        plan={permiso.codigo}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />
    </div>
  );
}