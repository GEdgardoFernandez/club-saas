import { useState, useEffect, useMemo } from 'react';

function normalizarPlan(planRaw) {
  const clave = String(planRaw || 'BASICO')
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
  onUsuarioGuardado,
  onClose,
  isOpen,
  { club = null, plan = null, usuarioAEditar = null } = {}
) => {
  const obtenerFechaHoy = () => new Date().toISOString().split('T')[0];
  const esEdicion = Boolean(usuarioAEditar?.id);

  const estadoInicial = useMemo(() => {
    if (usuarioAEditar?.id) {
      return {
        nombre: usuarioAEditar.nombre || '',
        email: usuarioAEditar.email || '',
        password: '',
        rol: String(usuarioAEditar.rol || 'recepcionista').toLowerCase(),
        activo: usuarioAEditar.activo !== false,
        club: club?.slug || '',
        created_at: usuarioAEditar.created_at
          ? String(usuarioAEditar.created_at).slice(0, 10)
          : obtenerFechaHoy(),
      };
    }
    return {
      nombre: '',
      email: '',
      password: '',
      rol: 'recepcionista',
      activo: true,
      club: club?.slug || '',
      created_at: obtenerFechaHoy(),
    };
  }, [club?.slug, usuarioAEditar]);

  const [formData, setFormData] = useState(estadoInicial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const rolUsuario = obtenerRolDesdeToken(token);
  const esAdmin =
    rolUsuario === 'admin' ||
    rolUsuario === 'administrador' ||
    rolUsuario === 'superadmin';
  const planActivo = normalizarPlan(plan || club?.plan || 'BASICO');
  const permitidoPorPlan = planActivo === 'INTERMEDIO' || planActivo === 'AVANZADO';

  useEffect(() => {
    if (isOpen) {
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
      const msg = 'No tenés permisos para gestionar usuarios.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (!permitidoPorPlan) {
      const msg = 'La gestión de personal requiere Plan Intermedio o superior.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (!esEdicion && (!formData.password || formData.password.length < 6)) {
      const msg = 'La contraseña inicial debe tener al menos 6 caracteres.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (esEdicion && formData.password && formData.password.length < 6) {
      const msg = 'La nueva contraseña debe tener al menos 6 caracteres.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    setLoading(true);
    try {
      const apiUrl =
        club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';

      const payload = {
        nombre: formData.nombre.trim(),
        email: formData.email.trim().toLowerCase(),
        rol: String(formData.rol || 'RECEPCIONISTA').toUpperCase(),
        activo: Boolean(formData.activo),
        ...(formData.password ? { password: formData.password } : {}),
        ...(club?.slug ? { club: club.slug } : {}),
        ...(club?.id ? { club_id: club.id } : {}),
      };

      const url = esEdicion
        ? `${apiUrl}/usuarios/${usuarioAEditar.id}`
        : `${apiUrl}/usuarios`;

      const response = await fetch(url, {
        method: esEdicion ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          data.error ||
            data.mensaje ||
            (esEdicion ? 'Error al actualizar el usuario.' : 'Error al crear el usuario.')
        );
      }

      if (typeof onUsuarioGuardado === 'function') {
        onUsuarioGuardado(data.usuario || data);
      }
      if (typeof onClose === 'function') {
        onClose();
      }
      return { exito: true, usuario: data.usuario || data };
    } catch (err) {
      const msg = err?.message || 'Error al procesar la solicitud.';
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
    esEdicion,
    permitidoPorPlan,
    planActivo,
    handleChange,
    handleSubmit,
  };
};