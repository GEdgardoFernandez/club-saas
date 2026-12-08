import { useEffect, useCallback, useMemo, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';
import { obtenerPermisosPlan } from './config/planes';
import Login from './pages/login/login';
import Dashboard from './pages/Dashboard';
import Socios from './pages/socios/socios';
import Finanzas from './pages/finanzas/Finanzas';
import Ingreso from './pages/ingreso/ingreso';
import AsistenciaClub from './pages/asistenciaClub/asistencia';
import ProtectedRoute from './routes/protectionRoutes/ProtectedRoute';
import Entradas from './pages/ventaEntradas/entradas';
import AdminClubes from './pages/AdminClubes';

function esSuperAdminActual(usuario) {
  const rolStore = String(usuario?.rol || usuario?.role || '').toUpperCase();
  if (rolStore === 'SUPERADMIN') return true;
  if (typeof window === 'undefined') return false;
  const rolLocal = String(window.localStorage.getItem('role') || '').toUpperCase();
  if (rolLocal === 'SUPERADMIN') return true;
  try {
    const token = window.localStorage.getItem('token');
    if (!token) return false;
    const payload = JSON.parse(
      window.atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );
    return String(payload?.role || payload?.rol || '').toUpperCase() === 'SUPERADMIN';
  } catch {
    return false;
  }
}

export default function App() {
  const { estaAutenticado, usuario, club, plan } = useAuthStore();
  const [alertaUpgrade, setAlertaUpgrade] = useState(null);

  const esSuperAdmin = useMemo(
    () => esSuperAdminActual(usuario),
    [usuario, estaAutenticado]
  );

  const permisosActuales = useMemo(
    () => obtenerPermisosPlan(club, plan),
    [club, plan]
  );

  useEffect(() => {
    const root = document.documentElement;
    const primary = club?.colorPrimario || club?.color_primario || '#0f172a';
    const secondary = club?.colorSecundario || club?.color_secundario || '#334155';
    const accent = club?.colorAcento || club?.color_acento || '#0284c7';

    root.style.setProperty('--club-primary', primary);
    root.style.setProperty('--club-secondary', secondary);
    root.style.setProperty('--club-accent', accent);

    if (esSuperAdmin) {
      document.title = 'SuperAdmin — Gestión de Clubes';
    } else if (club?.nombre) {
      document.title = `${club.nombre} — Gestión Deportiva`;
    }
  }, [club, esSuperAdmin]);

  // Escucha global de límites de plan (tanto desde el backend vía apiFetch como desde la UI)
  useEffect(() => {
    const onPlanLimitApi = (e) => {
      const detail = e?.detail || {};
      setAlertaUpgrade({
        titulo: 'Límite de plan alcanzado',
        mensaje:
          detail.mensaje ||
          `Tu institución está en ${permisosActuales.etiqueta}. Mejorá el plan para habilitar esta función.`,
        planActual: permisosActuales.etiqueta,
      });
    };

    const onSolicitarUpgradeUI = (e) => {
      const detail = e?.detail || {};
      const moduloTxt = detail.modulo ? ` (${detail.modulo})` : '';
      setAlertaUpgrade({
        titulo: 'Actualización de Plan SaaS',
        mensaje: `Esta funcionalidad${moduloTxt} requiere un plan superior al ${permisosActuales.etiqueta}.`,
        planActual: permisosActuales.etiqueta,
      });
    };

    window.addEventListener('saas:plan-limit', onPlanLimitApi);
    window.addEventListener('plan:solicitar-upgrade', onSolicitarUpgradeUI);

    return () => {
      window.removeEventListener('saas:plan-limit', onPlanLimitApi);
      window.removeEventListener('plan:solicitar-upgrade', onSolicitarUpgradeUI);
    };
  }, [permisosActuales.etiqueta]);

  const handleSolicitarUpgrade = useCallback(
    (planActual, modulo) => {
      window.dispatchEvent(
        new CustomEvent('plan:solicitar-upgrade', {
          detail: { planActual, modulo, club },
        })
      );
    },
    [club]
  );

  const rutaPorDefecto = !estaAutenticado
    ? '/login'
    : esSuperAdmin
    ? '/admin/clubes'
    : '/dashboard';

  return (
    <BrowserRouter>
      {/* Modal global de notificación / solicitud de upgrade de plan */}
      {alertaUpgrade && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem',
          }}
          onClick={() => setAlertaUpgrade(null)}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              maxWidth: '440px',
              width: '100%',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
              borderTop: '4px solid var(--club-accent, #0284c7)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.75rem',
                fontWeight: 700,
                textTransform: 'uppercase',
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                background: '#e0f2fe',
                color: '#0369a1',
                marginBottom: '0.6rem',
              }}
            >
              {alertaUpgrade.planActual}
            </span>
            <h3 style={{ margin: '0 0 0.5rem', color: '#0f172a', fontSize: '1.15rem' }}>
              {alertaUpgrade.titulo}
            </h3>
            <p style={{ margin: '0 0 1.25rem', color: '#475569', fontSize: '0.92rem', lineHeight: 1.5 }}>
              {alertaUpgrade.mensaje}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
              <button
                type="button"
                onClick={() => setAlertaUpgrade(null)}
                style={{
                  padding: '0.55rem 1rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#334155',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Entendido
              </button>
              <a
                href={`mailto:soporte@clubsaas.com?subject=${encodeURIComponent(
                  `Solicitud Upgrade Plan - ${club?.nombre || 'Institución'}`
                )}`}
                style={{
                  padding: '0.55rem 1rem',
                  borderRadius: '8px',
                  background: 'var(--club-primary, #0f172a)',
                  color: '#ffffff',
                  fontWeight: 600,
                  textDecoration: 'none',
                  fontSize: '0.9rem',
                }}
              >
                Solicitar Upgrade
              </a>
            </div>
          </div>
        </div>
      )}

      <Routes>
        {/* Rutas públicas */}
        <Route path="/login" element={<Login club={club} plan={plan} />} />
        <Route
          path="/ingreso"
          element={
            <Ingreso
              club={club}
              plan={plan}
              onSolicitarUpgrade={handleSolicitarUpgrade}
            />
          }
        />
        <Route
          path="/marcar-asistencia"
          element={
            <AsistenciaClub
              club={club}
              plan={plan}
              onSolicitarUpgrade={handleSolicitarUpgrade}
            />
          }
        />
        <Route
          path="/entradas"
          element={
            <Entradas
              club={club}
              plan={plan}
              onSolicitarUpgrade={handleSolicitarUpgrade}
            />
          }
        />

        {/* Ruta exclusiva SuperAdmin */}
        <Route
          element={
            <ProtectedRoute
              estaAutenticado={estaAutenticado}
              club={club}
              plan={plan}
              rolesPermitidos={['superadmin']}
              redirectTo="/dashboard"
              onSolicitarUpgrade={handleSolicitarUpgrade}
            />
          }
        >
          <Route
            path="/admin/clubes"
            element={
              <AdminClubes
                club={club}
                plan={plan}
                onSolicitarUpgrade={handleSolicitarUpgrade}
              />
            }
          />
        </Route>

        {/* Rutas protegidas generales (todos los planes) */}
        <Route
          element={
            <ProtectedRoute
              estaAutenticado={estaAutenticado}
              club={club}
              plan={plan}
              onSolicitarUpgrade={handleSolicitarUpgrade}
            />
          }
        >
          <Route
            path="/dashboard"
            element={
              <Dashboard
                club={club}
                plan={plan}
                onSolicitarUpgrade={handleSolicitarUpgrade}
              />
            }
          />
          <Route
            path="/socios"
            element={
              <Socios
                club={club}
                plan={plan}
                onSolicitarUpgrade={handleSolicitarUpgrade}
              />
            }
          />
        </Route>

        {/* Rutas protegidas desde Plan Intermedio */}
        <Route
          element={
            <ProtectedRoute
              estaAutenticado={estaAutenticado}
              club={club}
              plan={plan}
              requierePlan="INTERMEDIO"
              redirectTo="/dashboard"
              onSolicitarUpgrade={handleSolicitarUpgrade}
            />
          }
        >
          <Route
            path="/finanzas"
            element={
              <Finanzas
                club={club}
                plan={plan}
                onSolicitarUpgrade={handleSolicitarUpgrade}
              />
            }
          />
        </Route>

        {/* Redirección por defecto */}
        <Route path="*" element={<Navigate to={rutaPorDefecto} replace />} />
      </Routes>
    </BrowserRouter>
  );
}