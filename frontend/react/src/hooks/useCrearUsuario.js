import { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../services/api';
import { obtenerPermisosPlan } from '../config/planes';

function obtenerRolDesdeToken() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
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
  const permisos = useMemo(() => obtenerPermisosPlan(club, plan), [club, plan]);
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

  const rolUsuario = obtenerRolDesdeToken();
  const esAdmin =
    rolUsuario === 'admin' ||
    rolUsuario === 'administrador' ||
    rolUsuario === 'superadmin';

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

    if (!permisos.gestionUsuarios) {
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
      const payload = {
        nombre: formData.nombre.trim(),
        email: formData.email.trim().toLowerCase(),
        rol: String(formData.rol || 'RECEPCIONISTA').toUpperCase(),
        activo: Boolean(formData.activo),
        ...(formData.password ? { password: formData.password } : {}),
        ...(club?.slug ? { club: club.slug } : {}),
        ...(club?.id ? { club_id: club.id } : {}),
      };

      const endpoint = esEdicion ? `/usuarios/${usuarioAEditar.id}` : '/usuarios';

      const data = await apiFetch(endpoint, {
        method: esEdicion ? 'PUT' : 'POST',
        club,
        body: payload,
      });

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
    permisos,
    permitidoPorPlan: permisos.gestionUsuarios,
    planActivo: permisos.codigo,
    handleChange,
    handleSubmit,
  };
};