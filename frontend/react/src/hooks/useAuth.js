import { useState, useEffect } from 'react';

export function useAuth() {
  const [authState, setAuthState] = useState({
    isAdmin: false,
    user: null,
    loading: true
  });

  useEffect(() => {
    const verificarAutenticacion = () => {
      const token = localStorage.getItem('token');
      
      if (!token) {
        setAuthState({ isAdmin: false, user: null, loading: false });
        return;
      }

      try {
        // Decodificación segura nativa del JWT
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const payload = JSON.parse(window.atob(base64));
        
        // Limpieza estricta de strings para evitar espacios fantasmas como "administrador "
        const rolUsuario = payload.role ? payload.role.toLowerCase().trim() : 'recepcionista';
        const nombreUsuario = payload.sub ? payload.sub.toLowerCase().trim() : ''; 

        // Regla de negocio centralizada para definir quién es Admin
        const esAdmin = rolUsuario === 'admin' || rolUsuario === 'administrador' || nombreUsuario === 'administrador';

        setAuthState({
          isAdmin: esAdmin,
          user: {
            id: payload.user_id,
            username: nombreUsuario,
            role: rolUsuario
          },
          loading: false
        });
      } catch (error) {
        console.error("Error crítico decodificando el token de seguridad:", error);
        setAuthState({ isAdmin: false, user: null, loading: false });
      }
    };

    verificarAutenticacion();
    
    // Opcional: Escuchar si el token cambia en otra pestaña/ventana del navegador
    window.addEventListener('storage', verificarAutenticacion);
    return () => window.removeEventListener('storage', verificarAutenticacion);
  }, []);

  return authState;
}

// forzar rebuildgit 