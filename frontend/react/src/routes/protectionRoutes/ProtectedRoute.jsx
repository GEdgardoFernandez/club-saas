import { Navigate, Outlet } from 'react-router-dom';

export default function ProtectedRoute({ estaAutenticado }) {
  if (!estaAutenticado) {
    // Si no está logeado con rol autorizado, redirección directa al login
    return <Navigate to="/login" replace />;
  }

  // Si está todo legal, renderiza la página interna (el Dashboard)
  return <Outlet />;
}