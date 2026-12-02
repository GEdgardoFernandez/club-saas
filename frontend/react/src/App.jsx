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
export default function App() {
  const { estaAutenticado } = useAuthStore();

  return (
    <BrowserRouter>
      <Routes>
        {/* Rutas públicas */}
        <Route path="/login" element={<Login />} />
        <Route path="/ingreso" element={<Ingreso />} />
        <Route path="/marcar-asistencia" element={<AsistenciaClub />} />
        <Route path="/entradas" element={<Entradas />} />

        {/* Rutas protegidas */}
        <Route element={<ProtectedRoute estaAutenticado={estaAutenticado} />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/socios" element={<Socios />} />
          <Route path="/finanzas" element={<Finanzas />} />
        </Route>

        {/* Redirección por defecto */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}