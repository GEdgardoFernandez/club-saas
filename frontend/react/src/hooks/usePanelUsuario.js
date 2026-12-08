import { useState, useEffect, useCallback, useMemo } from 'react';
import { apiFetch } from '../services/api';
import { obtenerPermisosPlan } from '../config/planes';

export const usePanelUsuario = ({ club = null, plan = null } = {}) => {
  const permisos = useMemo(() => obtenerPermisosPlan(club, plan), [club, plan]);
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  let rolUsuario = 'recepcionista';
  let nombreUsuario = 'Usuario';

  if (token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      rolUsuario = payload.role ? String(payload.role).toLowerCase().trim() : 'recepcionista';
      nombreUsuario = payload.sub ? String(payload.sub).trim() : 'Usuario';
    } catch (err) {
      console.error('Error verificando credenciales en el Panel:', err);
    }
  }

  const esAdmin =
    rolUsuario === 'admin' ||
    rolUsuario === 'administrador' ||
    rolUsuario === 'superadmin' ||
    nombreUsuario.toLowerCase() === 'administrador';

  const [vistaActiva, setVistaActiva] = useState('');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorPanel, setErrorPanel] = useState(null);
  const [listas, setListas] = useState({ usuarios: [], socios: [], finanzas: null });

  useEffect(() => {
    if (!esAdmin) {
      setVistaActiva('');
      return;
    }
    setVistaActiva(permisos.finanzas ? 'finanzas' : 'socios');
  }, [esAdmin, permisos.finanzas]);

  const toggleMenu = () => setMenuAbierto((prev) => !prev);

  const cambiarVista = (vista) => {
    setErrorPanel(null);
    setVistaActiva(vista);
    setMenuAbierto(false);
  };

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    localStorage.removeItem('club_activo');
    window.location.href = '/login';
  };

  const cargarDatosAdmin = useCallback(
    async (tipo) => {
      if (!esAdmin || !tipo) return;
      if (tipo === 'finanzas' && !permisos.finanzas) return;
      if (tipo === 'usuarios' && !permisos.gestionUsuarios) return;

      setLoading(true);
      setErrorPanel(null);
      try {
        const data = await apiFetch(`/${tipo}`, { club });
        setListas((prev) => ({ ...prev, [tipo]: data }));
      } catch (err) {
        console.error(`Error cargando ${tipo}:`, err);
        setErrorPanel(err?.message || `Error cargando ${tipo}`);
      } finally {
        setLoading(false);
      }
    },
    [esAdmin, permisos.finanzas, permisos.gestionUsuarios, club]
  );

  useEffect(() => {
    if (vistaActiva === 'usuarios') cargarDatosAdmin('usuarios');
    if (vistaActiva === 'socios') cargarDatosAdmin('socios');
    if (vistaActiva === 'finanzas') cargarDatosAdmin('finanzas');
  }, [vistaActiva, cargarDatosAdmin]);

  const toggleEstadoUsuario = async (usuario) => {
    if (!usuario?.id) return { exito: false };
    setLoading(true);
    setErrorPanel(null);
    try {
      const data = await apiFetch(`/usuarios/${usuario.id}`, {
        method: 'PUT',
        club,
        body: { activo: !usuario.activo },
      });
      await cargarDatosAdmin('usuarios');
      return { exito: true, data };
    } catch (err) {
      const msg = err?.message || 'Error al actualizar el usuario';
      setErrorPanel(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  const handleEliminar = async (tipo, id) => {
    if (tipo === 'socios' && !permisos.eliminarSocios) {
      const msg = 'La baja de socios requiere Plan Avanzado.';
      setErrorPanel(msg);
      return { exito: false, mensaje: msg };
    }

    setLoading(true);
    setErrorPanel(null);
    try {
      const data = await apiFetch(`/${tipo}/${id}`, {
        method: 'DELETE',
        club,
      });
      await cargarDatosAdmin(tipo);
      return { exito: true, data };
    } catch (err) {
      const msg = err?.message || 'Error al eliminar registro';
      setErrorPanel(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  return {
    nombreUsuario,
    rolUsuario,
    esAdmin,
    permisos,
    vistaActiva,
    menuAbierto,
    toggleMenu,
    cambiarVista,
    loading,
    errorPanel,
    listas,
    finanzas: listas.finanzas,
    cerrarSesion,
    toggleEstadoUsuario,
    handleEliminar,
    cargarDatosAdmin,
  };
};