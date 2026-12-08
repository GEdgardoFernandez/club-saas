import { useState, useEffect, useCallback } from 'react';

export const usePanelUsuario = ({ club = null, plan = null } = {}) => {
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

  const planActivo = String(plan || club?.plan || 'BASICO').toUpperCase();
  const apiUrl =
    club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';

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
    setVistaActiva(planActivo === 'BASICO' ? 'socios' : 'finanzas');
  }, [esAdmin, planActivo]);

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
      if (tipo === 'finanzas' && planActivo === 'BASICO') return;
      if (tipo === 'usuarios' && planActivo === 'BASICO') return;

      setLoading(true);
      setErrorPanel(null);
      try {
        const params = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';
        const response = await fetch(`${apiUrl}/${tipo}${params}`, {
          headers: { Authorization: `Bearer ${token || ''}` },
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error || `Error al cargar ${tipo}`);
        }
        setListas((prev) => ({ ...prev, [tipo]: data }));
      } catch (err) {
        console.error(`Error cargando ${tipo}:`, err);
        setErrorPanel(err?.message || `Error cargando ${tipo}`);
      } finally {
        setLoading(false);
      }
    },
    [esAdmin, planActivo, club?.slug, apiUrl, token]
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
      const response = await fetch(`${apiUrl}/usuarios/${usuario.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token || ''}`,
        },
        body: JSON.stringify({ activo: !usuario.activo }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo actualizar el estado del usuario');
      }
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
    if (tipo === 'socios' && planActivo !== 'AVANZADO') {
      const msg = 'La baja de socios requiere Plan Avanzado.';
      setErrorPanel(msg);
      return { exito: false, mensaje: msg };
    }

    setLoading(true);
    setErrorPanel(null);
    try {
      const response = await fetch(`${apiUrl}/${tipo}/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token || ''}` },
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo eliminar el registro');
      }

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