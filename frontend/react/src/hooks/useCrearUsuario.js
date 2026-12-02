import { useState, useEffect, useMemo } from 'react';

function normalizarPlan(planRaw) {
  const clave = String(planRaw || 'AVANZADO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function obtenerRolDesdeToken(token) {
  if (!token) return 'recepcionista';
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(window.atob(base64));
    return payload.role ? String(payload.role).toLowerCase().trim() : 'recepcionista';
  } catch {
    return 'recepcionista';
  }
}

export const useCrearUsuario = (
  onUsuarioCreado,
  onClose,
  isOpen,
  { club = null, plan = null } = {}
) => {
  const obtenerFechaHoy = () => new Date().toISOString().split('T')[0];

  const estadoInicial = useMemo(
    () => ({
      nombre: '',
      email: '',
      password: '',
      rol: 'recepcionista',
      activo: true,
      club: club?.slug || '',
      created_at: obtenerFechaHoy(),
    }),
    [club?.slug]
  );

  const [formData, setFormData] = useState(estadoInicial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const rolUsuario = obtenerRolDesdeToken(token);
  const esAdmin = rolUsuario === 'admin' || rolUsuario === 'administrador';
  const planActivo = normalizarPlan(plan || club?.plan || 'AVANZADO');
  const permitidoPorPlan = planActivo === 'INTERMEDIO' || planActivo === 'AVANZADO';

  useEffect(() => {
    if (!isOpen) {
      setFormData(estadoInicial);
      setError(null);
    }
  }, [isOpen, estadoInicial]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!esAdmin) {
      const msg = 'No tenés permisos para crear usuarios.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (!permitidoPorPlan) {
      const msg = 'La gestión de personal requiere Plan Intermedio o superior.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    setLoading(true);
    try {
      const apiUrl =
        club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';

      const payload = {
        ...formData,
        ...(club?.slug ? { club: club.slug } : {}),
        ...(club?.id ? { club_id: club.id } : {}),
      };

      const response = await fetch(`${apiUrl}/usuarios`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || data.mensaje || 'Error al crear el usuario.');
      }

      if (typeof onUsuarioCreado === 'function') {
        onUsuarioCreado(data.usuario || data);
      }
      if (typeof onClose === 'function') {
        onClose();
      }
      return { exito: true, usuario: data.usuario || data };
    } catch (err) {
      const msg = err?.message || 'Error al procesar el alta.';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  return {
    formData,
    loading,
    error,
    esAdmin,
    permitidoPorPlan,
    planActivo,
    handleChange,
    handleSubmit,
  };
};