import { useState, useEffect, useCallback } from 'react';

function leerClubActivo() {
  if (typeof window === 'undefined') return {};
  try {
    const raw =
      window.localStorage.getItem('club_activo') ||
      window.localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function useFinanzasStore({ club: clubProp = null, plan: planProp = null } = {}) {
  const clubActivo = clubProp && typeof clubProp === 'object' ? clubProp : leerClubActivo();
  const planActivo = String(
    planProp || clubActivo?.plan || clubActivo?.plan_nombre || 'AVANZADO'
  ).toUpperCase();

  const apiUrl =
    clubActivo?.apiUrl ||
    clubActivo?.api_url ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const clubSlugInicial = clubActivo?.slug ? String(clubActivo.slug).toLowerCase() : 'TODOS';

  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [clubSeleccionado, setClubSeleccionado] = useState(clubSlugInicial);

  const hoy = new Date();
  const [mesSeleccionado, setMesSeleccionado] = useState(hoy.getMonth() + 1);
  const [anioSeleccionado, setAnioSeleccionado] = useState(hoy.getFullYear());

  const [detalle, setDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(true);
  const [errorDetalle, setErrorDetalle] = useState(null);

  useEffect(() => {
    if (clubActivo?.slug) {
      setClubSeleccionado(String(clubActivo.slug).toLowerCase());
    }
  }, [clubActivo?.slug]);

  const fetchTotales = useCallback(async () => {
    if (planActivo === 'BASICO') {
      setDatos(null);
      setCargando(false);
      setError(null);
      return;
    }

    setCargando(true);
    setError(null);

    try {
      const token =
        typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
      const params = new URLSearchParams({
        mes: String(mesSeleccionado),
        anio: String(anioSeleccionado),
      });

      const clubFiltro =
        clubSeleccionado && clubSeleccionado !== 'TODOS' && clubSeleccionado !== 'total'
          ? clubSeleccionado
          : clubActivo?.slug || '';

      if (clubFiltro) {
        params.set('club', clubFiltro);
      }

      const res = await fetch(`${apiUrl}/finanzas/total?${params.toString()}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Error al cargar los datos financieros');
      }

      setDatos(data);
    } catch (err) {
      setError(err?.message || 'Error al cargar finanzas');
    } finally {
      setCargando(false);
    }
  }, [apiUrl, clubActivo?.slug, clubSeleccionado, mesSeleccionado, anioSeleccionado, planActivo]);

  useEffect(() => {
    fetchTotales();
  }, [fetchTotales]);

  const fetchDetalle = useCallback(async () => {
    if (planActivo === 'BASICO') {
      setDetalle(null);
      setCargandoDetalle(false);
      setErrorDetalle(null);
      return;
    }

    setCargandoDetalle(true);
    setErrorDetalle(null);

    try {
      const token =
        typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
      const params = new URLSearchParams({
        mes: String(mesSeleccionado),
        anio: String(anioSeleccionado),
      });

      const clubFiltro =
        clubSeleccionado && clubSeleccionado !== 'TODOS' && clubSeleccionado !== 'total'
          ? clubSeleccionado
          : clubActivo?.slug || '';

      if (clubFiltro) {
        params.set('club', clubFiltro);
      }

      const res = await fetch(`${apiUrl}/finanzas/detalle?${params.toString()}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Error al cargar el detalle financiero');
      }

      setDetalle(data);
    } catch (err) {
      setErrorDetalle(err?.message || 'Error al cargar el detalle financiero');
    } finally {
      setCargandoDetalle(false);
    }
  }, [apiUrl, clubActivo?.slug, clubSeleccionado, mesSeleccionado, anioSeleccionado, planActivo]);

  useEffect(() => {
    fetchDetalle();
  }, [fetchDetalle]);

  const refrescarTodo = useCallback(async () => {
    await Promise.all([fetchTotales(), fetchDetalle()]);
  }, [fetchTotales, fetchDetalle]);

  const datosActuales =
    datos && typeof datos === 'object' && clubSeleccionado in datos
      ? datos[clubSeleccionado]
      : datos;

  return {
    datosActuales,
    datos,
    clubSeleccionado,
    setClubSeleccionado,
    mesSeleccionado,
    setMesSeleccionado,
    anioSeleccionado,
    setAnioSeleccionado,
    cargando,
    error,
    detalle,
    cargandoDetalle,
    errorDetalle,
    fetchDetalle,
    refrescarTodo,
  };
}