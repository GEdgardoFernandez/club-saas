import { useMemo } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

function obtenerClubGuardado() {
  try {
    const raw =
      localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function decodificarJwt(token) {
  if (!token) return null;
  try {
    const partes = String(token).split('.');
    if (partes.length < 2) return null;
    const base64Url = partes[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(window.atob(base64));
  } catch {
    return null;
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

const NIVEL_PLAN = {
  BASICO: 1,
  INTERMEDIO: 2,
  AVANZADO: 3,
};

function validarPermisoPlan({ club = {}, planProp = null, requierePlan = null, feature = null }) {
  const codigoPlan = normalizarClavePlan(
    planProp || club?.plan || club?.plan_nombre || club?.tipo_plan || 'AVANZADO'
  );

  if (feature) {
    const custom =
      club?.funciones_plan ||
      club?.funcionesPlan ||
      club?.features ||
      club?.permisos_plan ||
      null;

    if (Array.isArray(custom)) {
      const set = new Set(custom.map((item) => String(item).toLowerCase()));
      if (!set.has(String(feature).toLowerCase())) {
        return false;
      }
    } else if (custom && typeof custom === 'object') {
      const claveFeature = String(feature);
      const claveSnake = claveFeature.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`);
      const valor = custom[claveFeature] ?? custom[claveSnake];
      if (valor !== undefined) {
        return Boolean(valor);
      }
    }
  }

  if (requierePlan) {
    const minimo = normalizarClavePlan(requierePlan);
    return (NIVEL_PLAN[codigoPlan] ?? 3) >= (NIVEL_PLAN[minimo] ?? 1);
  }

  return true;
}

export default function ProtectedRoute({
  estaAutenticado,
  club: clubProp = null,
  plan: planProp = null,
  rolesPermitidos = null,
  requierePlan = null,
  feature = null,
  redirectTo = '/dashboard',
  bloquearEnSitio = false,
  onSolicitarUpgrade,
  children,
}) {
  const location = useLocation();

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const payloadToken = useMemo(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    return decodificarJwt(token);
  }, []);

  const autenticado =
    typeof estaAutenticado === 'boolean'
      ? estaAutenticado
      : Boolean(payloadToken);

  if (!autenticado) {
    const loginPath = club?.slug
      ? `/login?club=${encodeURIComponent(club.slug)}`
      : '/login';
    return <Navigate to={loginPath} state={{ from: location }} replace />;
  }

  const rolActual = String(
    payloadToken?.role || payloadToken?.rol || localStorage.getItem('role') || ''
  )
    .toLowerCase()
    .trim();

  if (Array.isArray(rolesPermitidos) && rolesPermitidos.length > 0) {
    const permitidosLower = rolesPermitidos.map((r) => String(r).toLowerCase().trim());
    if (!permitidosLower.includes(rolActual)) {
      return <Navigate to={redirectTo} state={{ from: location }} replace />;
    }
  }

  const planEfectivo =
    rolActual === 'superadmin'
      ? 'AVANZADO'
      : normalizarClavePlan(
          planProp ||
            payloadToken?.plan ||
            club?.plan ||
            club?.plan_nombre ||
            localStorage.getItem('plan') ||
            'AVANZADO'
        );

  const autorizadoPorPlan =
    rolActual === 'superadmin' ||
    validarPermisoPlan({
      club,
      planProp: planEfectivo,
      requierePlan,
      feature,
    });

  if (!autorizadoPorPlan) {
    if (bloquearEnSitio) {
      const colorPrimario = club?.colorPrimario || club?.color_primario || '#0f172a';
      const colorAcento = club?.colorAcento || club?.color_acento || '#0284c7';

      return (
        <div
          style={{
            minHeight: '60vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
            fontFamily: 'system-ui, -apple-system, sans-serif',
          }}
        >
          <div
            role="status"
            style={{
              maxWidth: '460px',
              width: '100%',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              borderRadius: '14px',
              padding: '22px 24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <strong style={{ fontSize: '1rem', color: colorPrimario }}>
              Función no disponible en tu plan actual ({planEfectivo})
            </strong>
            <p style={{ margin: 0, fontSize: '0.9rem', lineHeight: 1.5 }}>
              Esta sección requiere un plan superior o tener la función habilitada para{' '}
              {club?.nombre || 'el club'}.
            </p>
            {typeof onSolicitarUpgrade === 'function' && (
              <button
                type="button"
                onClick={() => onSolicitarUpgrade(planEfectivo, feature || requierePlan)}
                style={{
                  alignSelf: 'flex-start',
                  backgroundColor: colorAcento,
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '8px 16px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Mejorar plan
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <Navigate
        to={redirectTo}
        state={{ from: location, motivo: 'plan_restringido', plan: planEfectivo }}
        replace
      />
    );
  }

  const contextoOutlet = {
    club,
    plan: planEfectivo,
    onSolicitarUpgrade,
  };

  return children ?? <Outlet context={contextOutlet} />;
}