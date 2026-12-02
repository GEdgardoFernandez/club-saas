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

export function useAuth(club = null, planProp = null) {
  const [authState, setAuthState] = useState({
    isAdmin: false,
    user: null,
    plan: planProp || club?.plan || 'AVANZADO',
    loading: true,
  });

  useEffect(() => {
    const verificarAutenticacion = () => {
      const token = localStorage.getItem('token');

      if (!token) {
        setAuthState({
          isAdmin: false,
          user: null,
          plan: planProp || club?.plan || 'BASICO',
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
          nombreUsuario.toLowerCase() === 'administrador';

        const planActivo = String(
          planProp ||
            payload.plan ||
            club?.plan ||
            club?.plan_nombre ||
            'AVANZADO'
        ).toUpperCase();

        setAuthState({
          isAdmin: esAdmin,
          user: {
            id: payload.user_id ?? payload.id ?? null,
            username: nombreUsuario,
            role: rolUsuario,
            club: payload.club || club?.slug || null,
          },
          plan: planActivo,
          loading: false,
        });
      } catch (error) {
        console.error('Error decodificando el token de seguridad:', error);
        setAuthState({
          isAdmin: false,
          user: null,
          plan: planProp || club?.plan || 'BASICO',
          loading: false,
        });
      }
    };

    verificarAutenticacion();
    window.addEventListener('storage', verificarAutenticacion);
    return () => window.removeEventListener('storage', verificarAutenticacion);
  }, [club?.plan, club?.plan_nombre, club?.slug, planProp]);

  return authState;
}