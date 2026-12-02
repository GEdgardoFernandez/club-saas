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
    nombreUsuario.toLowerCase() === 'administrador';

  const planActivo = String(plan || club?.plan || 'AVANZADO').toUpperCase();
  const apiUrl =
    club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';

  const [vistaActiva, setVistaActiva] = useState('');
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [listas, setListas] = useState({ usuarios: [], socios: [], finanzas: null });
  const [nuevoUsuario, setNuevoUsuario] = useState({
    username: '',
    password: '',
    role: 'recepcionista',
  });

  useEffect(() => {
    if (!esAdmin) {
      setVistaActiva('');
      return;
    }
    setVistaActiva(planActivo === 'BASICO' ? 'socios' : 'finanzas');
  }, [esAdmin, planActivo]);

  const toggleMenu = () => setMenuAbierto((prev) => !prev);

  const cambiarVista = (vista) => {
    setVistaActiva(vista);
    setMenuAbierto(false);
  };

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    window.location.href = '/login';
  };

  const cargarDatosAdmin = useCallback(
    async (tipo) => {
      if (!esAdmin || !tipo) return;
      if (tipo === 'finanzas' && planActivo === 'BASICO') return;
      if (tipo === 'usuarios' && planActivo === 'BASICO') return;

      setLoading(true);
      try {
        const params = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';
        const response = await fetch(`${apiUrl}/${tipo}${params}`, {
          headers: { Authorization: `Bearer ${token || ''}` },
        });
        if (response.ok) {
          const data = await response.json().catch(() => null);
          setListas((prev) => ({ ...prev, [tipo]: data }));
        }
      } catch (err) {
        console.error(`Error cargando ${tipo}:`, err);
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

  const handleCrearUsuario = async (e) => {
    e.preventDefault();
    if (!nuevoUsuario.username || !nuevoUsuario.password) {
      return { exito: false, mensaje: 'Completá usuario y contraseña.' };
    }
    if (planActivo === 'BASICO') {
      return {
        exito: false,
        mensaje: 'La creación de personal requiere Plan Intermedio o superior.',
      };
    }

    setLoading(true);
    try {
      const response = await fetch(`${apiUrl}/usuarios`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token || ''}`,
        },
        body: JSON.stringify({
          ...nuevoUsuario,
          ...(club?.slug ? { club: club.slug } : {}),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'No se pudo crear el usuario');
      }

      setNuevoUsuario({ username: '', password: '', role: 'recepcionista' });
      await cargarDatosAdmin('usuarios');
      return { exito: true, data };
    } catch (err) {
      return { exito: false, mensaje: err?.message || 'Error al crear usuario' };
    } finally {
      setLoading(false);
    }
  };

  const handleEliminar = async (tipo, id) => {
    if (tipo === 'socios' && planActivo !== 'AVANZADO') {
      return {
        exito: false,
        mensaje: 'La eliminación definitiva de socios requiere Plan Avanzado.',
      };
    }

    setLoading(true);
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
      return { exito: false, mensaje: err?.message || 'Error al eliminar registro' };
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
    listas,
    finanzas: listas.finanzas,
    nuevoUsuario,
    setNuevoUsuario,
    cerrarSesion,
    handleCrearUsuario,
    handleEliminar,
    cargarDatosAdmin,
  };
};