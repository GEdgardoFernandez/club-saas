import { createContext, useContext, useState } from 'react';

// 1. Creamos el contexto global
const AuthContext = createContext();

// 2. Creamos el Proveedor que envolverá a la aplicación
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('user');
    return savedUser ? JSON.parse(savedUser) : null;
  });
  
  const [token, setToken] = useState(() => localStorage.getItem('token'));
  const [error, setError] = useState(null);

  const login = async (email, password) => {
    setError(null);
    
    // Definimos las URLs posibles: primero la de la variable de entorno, y luego la de respaldo local
    const urlsAProbar = [];
    if (import.meta.env.VITE_API_URL) {
      urlsAProbar.push(`${import.meta.env.VITE_API_URL}/login`);
    }
    // Ruta de respaldo para desarrollo local o si no está definida la variable
    urlsAProbar.push('http://localhost:5000/login');

    let response = null;
    let data = null;

    // Intentamos secuencialmente con las rutas disponibles
    for (const url of urlsAProbar) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        
        // Si el servidor responde (incluso con error 401/404 de credenciales), tomamos la respuesta
        if (res.status !== 404 && res.status !== 0) {
          response = res;
          break;
        }
      } catch (err) {
        // Si hay un fallo de red (servidor apagado), continúa con la siguiente opción
        console.warn(`No se pudo conectar a ${url}, probando siguiente opción...`);
      }
    }

    if (!response) {
      setError('No se pudo establecer conexión con el servidor.');
      return false;
    }

    try {
      data = await response.json();
    } catch (e) {
      throw new Error('Error al interpretar la respuesta del servidor.');
    }

    if (!response.ok) {
      setError(data.error || 'Error al iniciar sesión');
      return false;
    }

    console.log("Respuesta completa del Backend Flask:", data);

    // Guardamos físicamente
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.usuario || data.user));
    
    // Actualizamos el estado GLOBAL
    setToken(data.token);
    setUser(data.usuario || data.user);
    return true;
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setToken(null);
    setUser(null);
  };

  // Verificación de seguridad integrada
  // ⚠️ ATENCIÓN: Asegurate de que en tu base de datos el campo sea 'rol' (en minúscula) y que devuelva 'admin' o 'recepcionista'
  const estaAutenticado = !!token && (user?.rol === 'admin' || user?.rol === 'recepcionista' || user?.role === 'admin');

  return (
    <AuthContext.Provider value={{ user, token, error, login, logout, estaAutenticado }}>
      {children}
    </AuthContext.Provider>
  );
}

// 3. El hook sigue exportándose igual para no romper tus otros archivos
export function useAuthStore() {
  return useContext(AuthContext);
}