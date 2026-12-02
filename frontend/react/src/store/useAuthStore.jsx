import { createContext, useContext, useState, useCallback, useMemo } from 'react';

const AuthContext = createContext(null);

function leerJsonLocal(clave, fallback = null) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(clave);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function normalizarPlan(planRaw) {
  if (!planRaw) return 'AVANZADO';
  const clave = String(planRaw)
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

export function AuthProvider({ children, clubInicial = null, planInicial = null }) {
  const [user, setUser] = useState(() => leerJsonLocal('user', null));
  const [token, setToken] = useState(() =>
    typeof window !== 'undefined' ? window.localStorage.getItem('token') : null
  );
  const [club, setClubState] = useState(() => {
    if (clubInicial && typeof clubInicial === 'object') return clubInicial;
    return leerJsonLocal('club_activo', null) || leerJsonLocal('club', null);
  });
  const [plan, setPlanState] = useState(() =>
    normalizarPlan(
      planInicial ||
        clubInicial?.plan ||
        clubInicial?.plan_nombre ||
        (typeof window !== 'undefined' ? window.localStorage.getItem('plan') : null) ||
        'AVANZADO'
    )
  );
  const [error, setError] = useState(null);

  const setClub = useCallback((nuevoClub) => {
    setClubState(nuevoClub);
    if (typeof window === 'undefined') return;
    if (nuevoClub && typeof nuevoClub === 'object') {
      window.localStorage.setItem('club_activo', JSON.stringify(nuevoClub));
      if (nuevoClub.plan || nuevoClub.plan_nombre) {
        const normalizado = normalizarPlan(nuevoClub.plan || nuevoClub.plan_nombre);
        setPlanState(normalizado);
        window.localStorage.setItem('plan', normalizado);
      }
    } else {
      window.localStorage.removeItem('club_activo');
    }
  }, []);

  const setPlan = useCallback((nuevoPlan) => {
    const normalizado = normalizarPlan(nuevoPlan);
    setPlanState(normalizado);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('plan', normalizado);
    }
  }, []);

  const login = useCallback(
    async (email, password, clubSlugParam = null) => {
      setError(null);

      const apiBase =
        club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || '';
      const urlsAProbar = [];
      if (apiBase) {
        urlsAProbar.push(`${apiBase}/login`);
      }
      urlsAProbar.push('http://localhost:5000/login');

      let response = null;

      for (const url of urlsAProbar) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email,
              password,
              ...((clubSlugParam || club?.slug)
                ? { club: clubSlugParam || club.slug }
                : {}),
            }),
          });

          if (res.status !== 404 && res.status !== 0) {
            response = res;
            break;
          }
        } catch {
          // Continúa con la siguiente URL candidata
        }
      }

      if (!response) {
        setError('No se pudo establecer conexión con el servidor.');
        return false;
      }

      let data = null;
      try {
        data = await response.json();
      } catch {
        setError('Error al interpretar la respuesta del servidor.');
        return false;
      }

      if (!response.ok) {
        setError(data?.error || 'Error al iniciar sesión');
        return false;
      }

      const usuarioRecibido = data.usuario || data.user || null;
      const tokenRecibido = data.token || null;
      const clubRecibido = data.club || club || null;
      const planRecibido = normalizarPlan(
        data.plan ||
          clubRecibido?.plan ||
          clubRecibido?.plan_nombre ||
          plan ||
          'AVANZADO'
      );

      if (typeof window !== 'undefined') {
        if (tokenRecibido) window.localStorage.setItem('token', tokenRecibido);
        if (usuarioRecibido) {
          window.localStorage.setItem('user', JSON.stringify(usuarioRecibido));
        }
        if (clubRecibido) {
          window.localStorage.setItem('club_activo', JSON.stringify(clubRecibido));
        }
        window.localStorage.setItem('plan', planRecibido);
      }

      setToken(tokenRecibido);
      setUser(usuarioRecibido);
      if (clubRecibido) setClubState(clubRecibido);
      setPlanState(planRecibido);
      return true;
    },
    [club, plan]
  );

  const logout = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('token');
      window.localStorage.removeItem('user');
      window.localStorage.removeItem('role');
    }
    setToken(null);
    setUser(null);
  }, []);

  const rol = String(user?.rol || user?.role || '').toLowerCase().trim();
  const estaAutenticado =
    Boolean(token) &&
    (rol === 'admin' || rol === 'administrador' || rol === 'recepcionista' || Boolean(user));

  const value = useMemo(
    () => ({
      user,
      token,
      club,
      setClub,
      plan,
      setPlan,
      error,
      login,
      logout,
      estaAutenticado,
    }),
    [user, token, club, setClub, plan, setPlan, error, login, logout, estaAutenticado]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthStore() {
  return useContext(AuthContext);
}