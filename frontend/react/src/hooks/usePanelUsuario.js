import { useState, useEffect } from 'react';

export const usePanelUsuario = () => {
  // ── A. SEGURIDAD Y TOKEN ──
  const token = localStorage.getItem('token');
  let rolUsuario = 'recepcionista';
  let nombreUsuario = 'Usuario';

  if (token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      
      rolUsuario = payload.role ? payload.role.toLowerCase().trim() : 'recepcionista';
      nombreUsuario = payload.sub ? payload.sub.trim() : 'Usuario';
    } catch (error) {
      console.error('Error verificando credenciales en el Panel:', error);
    }
  }

  const esAdmin = rolUsuario === 'admin' || rolUsuario === 'administrador' || nombreUsuario.toLowerCase() === 'administrador';

  // ── B. ESTADOS ──
  const [vistaActiva, setVistaActiva] = useState(''); 
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [listas, setListas] = useState({ usuarios: [], socios: [], finanzas: null });
  const [nuevoUsuario, setNuevoUsuario] = useState({ username: '', password: '', role: 'recepcionista' });

  // Redirección automática de vista inicial según rol
  useEffect(() => {
    if (esAdmin) {
      setVistaActiva('finanzas'); // El admin arranca viendo finanzas
    } else {
      setVistaActiva(''); // El recepcionista arranca con la pantalla limpia
    }
  }, [esAdmin]);

  const toggleMenu = () => setMenuAbierto(!menuAbierto);

  const cambiarVista = (vista) => {
    setVistaActiva(vista);
    setMenuAbierto(false); 
  };

  const cerrarSesion = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('role');
    alert('Sesión cerrada correctamente. Redireccionando...');
    window.location.href = '/login';
  };

  const cargarDatosAdmin = async (tipo) => {
    if (!esAdmin) return;
    setLoading(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/${tipo}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        setListas(prev => ({ ...prev, [tipo]: data }));
      }
    } catch (error) {
      console.error(`Error cargando ${tipo}:`, error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (vistaActiva === 'usuarios') cargarDatosAdmin('usuarios');
    if (vistaActiva === 'socios') cargarDatosAdmin('socios');
    if (vistaActiva === 'finanzas') cargarDatosAdmin('finanzas');
  }, [vistaActiva]);

  const handleCrearUsuario = async (e) => {
    e.preventDefault();
    if (!nuevoUsuario.username || !nuevoUsuario.password) return alert('Campos obligatorios');
    setLoading(true);
    try {
      const response = await fetch(import.meta.env.VITE_API_URL + '/usuarios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(nuevoUsuario)
      });
      if (response.ok) {
        alert('🚀 Recepcionista creado con éxito');
        setNuevoUsuario({ username: '', password: '', role: 'recepcionista' });
        cargarDatosAdmin('usuarios');
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleEliminar = async (tipo, id) => {
    if (!confirm(`¿Estás seguro de eliminar este ${tipo === 'usuarios' ? 'usuario' : 'socio'}?`)) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/${tipo}/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        alert('🔥 Registro eliminado de la DB');
        cargarDatosAdmin(tipo);
      }
    } catch (error) {
      console.error(error);
    }
  };

  // ── C. RETORNO DE LOGICA ──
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
    cargarDatosAdmin            
  };
};