import { useEffect, useCallback, useMemo } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';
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

  const esSuperAdmin = useMemo(() => esSuperAdminActual(usuario), [usuario, estaAutenticado]);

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

  const handleSolicitarUpgrade = useCallback((planActual, modulo) => {
    window.dispatchEvent(
      new CustomEvent('plan:solicitar-upgrade', {
        detail: { planActual, modulo, club },
      })
    );
  }, [club]);

  const rutaPorDefecto = !estaAutenticado
    ? '/login'
    : esSuperAdmin
    ? '/admin/clubes'
    : '/dashboard';

  return (
    <BrowserRouter>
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