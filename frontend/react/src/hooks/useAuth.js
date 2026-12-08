import { useState, useEffect } from 'react';

function decodificarJwt(token) {
  const partes = String(token || '').split('.');
  if (partes.length < 2) throw new Error('Token inválido');
  const base64Url = partes[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    window
      .atob(base64)
      .split('')
      .map((c) => `%${(`00${c.charCodeAt(0).toString(16)}`).slice(-2)}`)
      .join('')
  );
  return JSON.parse(jsonPayload);
}

function leerClubLocalStorage() {
  try {
    const raw =
      localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function useAuth(club = null, planProp = null) {
  const clubInicial = club || leerClubLocalStorage();

  const [authState, setAuthState] = useState({
    isAdmin: false,
    user: null,
    plan: String(
      planProp || clubInicial?.plan || clubInicial?.plan_nombre || 'BASICO'
    ).toUpperCase(),
    loading: true,
  });

  useEffect(() => {
    const verificarAutenticacion = () => {
      const token = localStorage.getItem('token');
      const clubGuardado = club || leerClubLocalStorage();

      if (!token) {
        setAuthState({
          isAdmin: false,
          user: null,
          plan: String(
            planProp || clubGuardado?.plan || clubGuardado?.plan_nombre || 'BASICO'
          ).toUpperCase(),
          loading: false,
        });
        return;
      }

      try {
        const payload = decodificarJwt(token);
        const rolUsuario = payload.role
          ? String(payload.role).toLowerCase().trim()
          : 'recepcionista';
        const nombreUsuario = payload.sub ? String(payload.sub).trim() : '';
        const esAdmin =
          rolUsuario === 'admin' ||
          rolUsuario === 'administrador' ||
          rolUsuario === 'superadmin' ||
          nombreUsuario.toLowerCase() === 'administrador';

        const planActivo = String(
          planProp ||
            payload.plan ||
            clubGuardado?.plan ||
            clubGuardado?.plan_nombre ||
            'BASICO'
        ).toUpperCase();

        setAuthState({
          isAdmin: esAdmin,
          user: {
            id: payload.user_id ?? payload.id ?? null,
            username: nombreUsuario,
            role: rolUsuario,
            club: payload.club || clubGuardado?.slug || null,
            club_id: payload.club_id ?? clubGuardado?.id ?? null,
          },
          plan: planActivo,
          loading: false,
        });
      } catch (error) {
        console.error('Error decodificando el token de seguridad:', error);
        setAuthState({
          isAdmin: false,
          user: null,
          plan: String(
            planProp || clubGuardado?.plan || clubGuardado?.plan_nombre || 'BASICO'
          ).toUpperCase(),
          loading: false,
        });
      }
    };

    verificarAutenticacion();
    window.addEventListener('storage', verificarAutenticacion);
    return () => window.removeEventListener('storage', verificarAutenticacion);
  }, [club, planProp]);

  return authState;
}