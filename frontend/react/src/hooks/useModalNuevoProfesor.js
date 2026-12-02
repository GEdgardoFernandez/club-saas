import { useState, useEffect, useCallback } from 'react';

const useModalNuevoProfesor = (club = null, plan = null) => {
  const [modalAbiertoProfesor, setModalAbiertoProfesor] = useState(false);
  const [disciplinas, setDisciplinas] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  const apiUrl =
    club?.apiUrl ||
    club?.api_url ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const planActivo = String(plan || club?.plan || 'AVANZADO').toUpperCase();
  const permitidoPorPlan = planActivo !== 'BASICO';

  const cargarDisciplinas = useCallback(async () => {
    setError(null);
    try {
      const token = localStorage.getItem('token') || '';
      const params = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';
      const response = await fetch(`${apiUrl}/disciplinas${params}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const data = await response.json().catch(() => []);
        setDisciplinas(Array.isArray(data) ? data : data?.disciplinas || []);
      } else {
        setError('No se pudieron cargar las disciplinas.');
      }
    } catch {
      setError('Error de red al cargar disciplinas.');
    }
  }, [apiUrl, club?.slug]);

  const guardarProfesor = async (datos) => {
    setError(null);

    if (!permitidoPorPlan) {
      const msg = 'La gestión de profesores requiere Plan Intermedio o superior.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    setCargando(true);
    try {
      const token = localStorage.getItem('token') || '';
      const payload = {
        ...datos,
        ...(club?.slug ? { club: club.slug } : {}),
        ...(club?.id ? { club_id: club.id } : {}),
      };

      const response = await fetch(`${apiUrl}/profesores/`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg = result.error || result.mensaje || 'No se pudo guardar el profesor.';
        setError(msg);
        return { exito: false, mensaje: msg };
      }

      return { exito: true, profesor: result.profesor || result };
    } catch {
      const msg = 'Error de conexión al guardar el profesor.';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    if (modalAbiertoProfesor) {
      cargarDisciplinas();
    }
  }, [modalAbiertoProfesor, cargarDisciplinas]);

  return {
    modalAbiertoProfesor,
    setModalAbiertoProfesor,
    disciplinas,
    cargando,
    error,
    permitidoPorPlan,
    cargarDisciplinas,
    guardarProfesor,
  };
};

export default useModalNuevoProfesor;