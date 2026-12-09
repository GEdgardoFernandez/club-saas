import { useState, useEffect, useMemo, useCallback } from 'react';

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

function normalizarClub(club, clubActivo = {}) {
  if (!club) return '';
  if (typeof club === 'object') {
    if (club.id != null && clubActivo?.id != null && Number(club.id) === Number(clubActivo.id)) {
      return String(clubActivo.slug || club.slug || club.id).trim().toLowerCase();
    }
    const valorObj = club.slug || club.nombre || '';
    return String(valorObj).trim().toLowerCase();
  }
  const limpio = String(club).trim().toLowerCase();
  if (!limpio) return '';
  if (clubActivo?.slug && limpio === String(clubActivo.slug).trim().toLowerCase()) {
    return String(clubActivo.slug).trim().toLowerCase();
  }
  return limpio;
}

function normalizarDisciplina(disciplina) {
  if (!disciplina) return null;
  const sinAcentos = String(disciplina)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (sinAcentos === 'voley') return 'Vóley';
  if (sinAcentos === 'gimnasio') return 'Gimnasio';
  if (sinAcentos === 'newcom') return 'Newcom';
  if (sinAcentos === 'ninguno' || sinAcentos === '') return null;
  return String(disciplina).trim();
}

export function useSociosStore({ club: clubProp = null, plan: planProp = null } = {}) {
  const clubActivo = clubProp && typeof clubProp === 'object' ? clubProp : leerClubActivo();
  const planActivo = String(
    planProp || clubActivo?.plan || clubActivo?.plan_nombre || 'AVANZADO'
  ).toUpperCase();

  const apiUrl =
    clubActivo?.apiUrl ||
    clubActivo?.api_url ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const [socios, setSocios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [filtroClub, setFiltroClub] = useState('TODOS');
  const [filtroDisciplina, setFiltroDisciplina] = useState('TODOS');
  const [ordenarAZ, setOrdenarAZ] = useState(false);

  const fetchConRespaldo = useCallback(
    async (endpoint, opciones) => {
      const urlsAProbar = [];
      if (apiUrl) {
        urlsAProbar.push(`${apiUrl}${endpoint}`);
      }
      if (apiUrl !== 'http://localhost:5000') {
        urlsAProbar.push(`http://localhost:5000${endpoint}`);
      }

      let response = null;

      for (const url of urlsAProbar) {
        try {
          const res = await fetch(url, opciones);
          if (res.status !== 404 && res.status !== 0) {
            response = res;
            break;
          }
        } catch {
          // Intenta con la siguiente URL alternativa
        }
      }

      return response;
    },
    [apiUrl]
  );

  const fetchSocios = useCallback(async () => {
    setCargando(true);
    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';

    try {
      const query = clubActivo?.slug
        ? `?club=${encodeURIComponent(clubActivo.slug)}`
        : '';

      const res = await fetchConRespaldo(`/socios/${query}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!res) {
        throw new Error('No se pudo establecer conexión con el servidor.');
      }

      if (!res.ok) {
        throw new Error('Acceso denegado o sesión expirada');
      }

      const data = await res.json().catch(() => []);
      const lista = Array.isArray(data) ? data : data?.socios || [];
      setSocios(lista);
      setError(null);
    } catch (err) {
      setError(err?.message || 'Error al cargar socios');
    } finally {
      setCargando(false);
    }
  }, [clubActivo?.slug, fetchConRespaldo]);

  useEffect(() => {
    fetchSocios();
  }, [fetchSocios]);

  const eliminarSocio = useCallback(
    async (socioId) => {
      const token =
        typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
      try {
        const res = await fetchConRespaldo(`/socios/${socioId}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        if (!res || !res.ok) {
          const data = res ? await res.json().catch(() => ({})) : {};
          throw new Error(data.error || 'No se pudo eliminar el socio');
        }

        setSocios((prev) => prev.filter((s) => s.id !== socioId));
        return { exito: true };
      } catch (err) {
        return { exito: false, error: err?.message || 'Error al eliminar socio' };
      }
    },
    [fetchConRespaldo]
  );

  const clubesDisponibles = useMemo(() => {
    const unicos = new Set(
      socios.map((s) => normalizarClub(s.club, clubActivo)).filter(Boolean)
    );
    return Array.from(unicos);
  }, [socios, clubActivo]);

  const disciplinasDisponibles = useMemo(() => {
    if (planActivo === 'BASICO') return [];
    const unicas = new Set(
      socios.map((s) => normalizarDisciplina(s.disciplina)).filter(Boolean)
    );
    return Array.from(unicas);
  }, [socios, planActivo]);

  const sociosFiltrados = useMemo(() => {
    let resultado = [...socios];

    if (busqueda.trim() !== '') {
      const termino = busqueda.toLowerCase().trim();
      resultado = resultado.filter((s) => {
        const coincideNombreCompleto = s.nombre_apellido
          ?.toLowerCase()
          .includes(termino);
        const coincideDni = s.dni?.toString().includes(termino);
        const coincideNumero = (s.numero_socio || s.id)
          ?.toString()
          .includes(termino);
        return coincideNombreCompleto || coincideDni || coincideNumero;
      });
    }

    if (filtroEstado === 'AL_DIA') {
      resultado = resultado.filter((s) => {
        const cuotaAlDia =
          s.estado === 'HABILITADO' || s.estado_dinamico === 'HABILITADO';
        if (planActivo === 'BASICO') return cuotaAlDia;
        return cuotaAlDia && s.apto_medico && s.apto_comportamiento;
      });
    } else if (filtroEstado === 'VENCIDA') {
      resultado = resultado.filter((s) => {
        const cuotaVencida =
          s.estado === 'DENEGADO' ||
          s.estado === 'SUSPENDIDO' ||
          s.estado_dinamico === 'DENEGADO';
        if (planActivo === 'BASICO') return cuotaVencida;
        const faltaPapeles = !s.apto_medico || !s.apto_comportamiento;
        return cuotaVencida || faltaPapeles;
      });
    }

    if (filtroClub !== 'TODOS') {
      const clubObjetivo = normalizarClub(filtroClub, clubActivo);
      resultado = resultado.filter((s) => {
        const clubSocio = normalizarClub(s.club || s.club_slug || s.club_nombre, clubActivo);
        if (clubSocio) {
          return clubSocio === clubObjetivo;
        }
        if (s.club_id != null && clubActivo?.id != null) {
          return Number(s.club_id) === Number(clubActivo.id);
        }
        return true;
      });
    }

    if (planActivo !== 'BASICO' && filtroDisciplina !== 'TODOS') {
      resultado = resultado.filter(
        (s) => normalizarDisciplina(s.disciplina) === filtroDisciplina
      );
    }

    if (ordenarAZ) {
      resultado.sort((a, b) =>
        (a.nombre_apellido || '').localeCompare(b.nombre_apellido || '')
      );
    }

    return resultado;
  }, [
    socios,
    busqueda,
    filtroEstado,
    filtroClub,
    filtroDisciplina,
    ordenarAZ,
    clubActivo,
    planActivo,
  ]);

  return {
    socios,
    sociosFiltrados,
    cargando,
    error,
    busqueda,
    setBusqueda,
    filtroEstado,
    setFiltroEstado,
    filtroClub,
    setFiltroClub,
    filtroDisciplina,
    setFiltroDisciplina,
    clubesDisponibles,
    disciplinasDisponibles,
    ordenarAZ,
    setOrdenarAZ,
    fetchSocios,
    eliminarSocio,
  };
}