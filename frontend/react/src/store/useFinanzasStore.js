import { useState, useEffect, useCallback } from 'react';

export function useFinanzasStore() {
  const [datos, setDatos] = useState({ codeva: null, unap: null, total: null });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
  const [clubSeleccionado, setClubSeleccionado] = useState('total');

  // 📅 Mes y año consultados — por defecto, el mes actual
  const hoy = new Date();
  const [mesSeleccionado, setMesSeleccionado] = useState(hoy.getMonth() + 1);
  const [anioSeleccionado, setAnioSeleccionado] = useState(hoy.getFullYear());

  // 🌟 NUEVO: detalle por disciplina/categoría
  const [detalle, setDetalle] = useState(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(true);
  const [errorDetalle, setErrorDetalle] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    setCargando(true);
    setError(null);

    const query = `?mes=${mesSeleccionado}&anio=${anioSeleccionado}`;

    Promise.all([
      fetch(import.meta.env.VITE_API_URL + '/finanzas/codeva' + query, {
        headers: { 'Authorization': `Bearer ${token}` }
      }).then(r => r.json()),
      fetch(import.meta.env.VITE_API_URL + '/finanzas/unap' + query, {
        headers: { 'Authorization': `Bearer ${token}` }
      }).then(r => r.json()),
      fetch(import.meta.env.VITE_API_URL + '/finanzas/total' + query, {
        headers: { 'Authorization': `Bearer ${token}` }
      }).then(r => r.json())
    ])
      .then(([codeva, unap, total]) => {
        setDatos({ codeva, unap, total });
        setCargando(false);
      })
      .catch((err) => {
        setError(err.message);
        setCargando(false);
      });
  }, [mesSeleccionado, anioSeleccionado]);

  // 🌟 NUEVO: carga (o recarga) el detalle por disciplina cada vez que cambia club/mes/año
  const fetchDetalle = useCallback(async () => {
    setCargandoDetalle(true);
    setErrorDetalle(null);
    try {
      const token = localStorage.getItem('token');

      const params = new URLSearchParams();
      // 'codeva' en pantalla ya corresponde a CODEBA; 'total' no manda filtro de club
      if (clubSeleccionado === 'codeva') params.set('club', 'codeba');
      else if (clubSeleccionado === 'unap') params.set('club', 'unap');
      params.set('mes', mesSeleccionado);
      params.set('anio', anioSeleccionado);

      const res = await fetch(`${import.meta.env.VITE_API_URL}/finanzas/detalle?${params.toString()}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Error al cargar el detalle financiero');
      }

      setDetalle(data);
    } catch (err) {
      setErrorDetalle(err.message);
    } finally {
      setCargandoDetalle(false);
    }
  }, [clubSeleccionado, mesSeleccionado, anioSeleccionado]);

  useEffect(() => {
    fetchDetalle();
  }, [fetchDetalle]);

  const datosActuales = datos[clubSeleccionado];

  return {
    datosActuales,
    clubSeleccionado,
    setClubSeleccionado,
    mesSeleccionado,
    setMesSeleccionado,
    anioSeleccionado,
    setAnioSeleccionado,
    cargando,
    error,
    // 🌟 NUEVO
    detalle,
    cargandoDetalle,
    errorDetalle,
    fetchDetalle
  };
}