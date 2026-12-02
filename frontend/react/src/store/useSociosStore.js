import { useState, useEffect, useMemo, useCallback } from 'react';

// Normaliza el club: fusiona "codeva" dentro de "codeba" (dato legado)
function normalizarClub(club) {
  const c = (club || '').toLowerCase();
  if (c === 'codeva') return 'codeba';
  return c;
}

// Normaliza la disciplina: agrupa variantes por acentos/mayúsculas y descarta valores basura
function normalizarDisciplina(disciplina) {
  if (!disciplina) return null;
  const sinAcentos = disciplina
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (sinAcentos === 'voley') return 'Vóley';
  if (sinAcentos === 'gimnasio') return 'Gimnasio';
  if (sinAcentos === 'newcom') return 'Newcom';
  if (sinAcentos === 'ninguno' || sinAcentos === '') return null;
  return disciplina;
}

export function useSociosStore() {
  const [socios, setSocios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [filtroClub, setFiltroClub] = useState('TODOS');
  const [filtroDisciplina, setFiltroDisciplina] = useState('TODOS');
  const [ordenarAZ, setOrdenarAZ] = useState(false);

  // 🌟 Función auxiliar inteligente para probar múltiples URLs (Entorno o Respaldo Local)
  const fetchConRespaldo = async (endpoint, opciones) => {
    const urlsAProbar = [];
    if (import.meta.env.VITE_API_URL) {
      urlsAProbar.push(`${import.meta.env.VITE_API_URL}${endpoint}`);
    }
    urlsAProbar.push(`http://localhost:5000${endpoint}`);

    let response = null;

    for (const url of urlsAProbar) {
      try {
        const res = await fetch(url, opciones);
        if (res.status !== 404 && res.status !== 0) {
          response = res;
          break;
        }
      } catch (err) {
        console.warn(`No se pudo conectar a ${url}, intentando siguiente alternativa...`);
      }
    }

    return response;
  };

  const fetchSocios = useCallback(async () => {
    setCargando(true);
    const token = localStorage.getItem('token'); 

    try {
      const res = await fetchConRespaldo('/socios/', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        }
      });

      if (!res) {
        throw new Error('No se pudo establecer conexión con el servidor en ninguna ruta.');
      }

      if (!res.ok) {
        throw new Error('Acceso denegado o sesión expirada');
      }

      const data = await res.json();
      setSocios(data);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    fetchSocios();
  }, [fetchSocios]);

  // 🗑️ Eliminar un socio (llama al backend y actualiza el estado local)
  const eliminarSocio = useCallback(async (socioId) => {
    const token = localStorage.getItem('token');
    try {
      const res = await fetchConRespaldo(`/socios/${socioId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      });

      if (!res || !res.ok) {
        const data = res ? await res.json().catch(() => ({})) : {};
        throw new Error(data.error || 'No se pudo eliminar el socio');
      }

      setSocios((prev) => prev.filter((s) => s.id !== socioId));
      return { exito: true };
    } catch (err) {
      return { exito: false, error: err.message };
    }
  }, []);

  // 🏷️ Listas de opciones disponibles, calculadas dinámicamente y normalizadas
  const clubesDisponibles = useMemo(() => {
    const unicos = new Set(socios.map((s) => normalizarClub(s.club)).filter(Boolean));
    return Array.from(unicos);
  }, [socios]);

  const disciplinasDisponibles = useMemo(() => {
    const unicas = new Set(socios.map((s) => normalizarDisciplina(s.disciplina)).filter(Boolean));
    return Array.from(unicas);
  }, [socios]);

  const sociosFiltrados = useMemo(() => {
    let resultado = [...socios];

    if (busqueda.trim() !== '') {
      const termino = busqueda.toLowerCase().trim();
      resultado = resultado.filter(s => {
        const coincideNombreCompleto = s.nombre_apellido?.toLowerCase().includes(termino);
        const coincideDni = s.dni?.toString().includes(termino);
        const coincideNumero = (s.numero_socio || s.id)?.toString().includes(termino);
        return coincideNombreCompleto || coincideDni || coincideNumero;
      });
    }

    if (filtroEstado === 'AL_DIA') {
      resultado = resultado.filter(s => {
        const cuotaAlDia = s.estado === 'HABILITADO' || s.estado_dinamico === 'HABILITADO';
        return cuotaAlDia && s.apto_medico && s.apto_comportamiento;
      });
    } else if (filtroEstado === 'VENCIDA') {
      resultado = resultado.filter(s => {
        const cuotaVencida = s.estado === 'DENEGADO' || s.estado === 'SUSPENDIDO' || s.estado_dinamico === 'DENEGADO';
        const faltaPapeles = !s.apto_medico || !s.apto_comportamiento;
        return cuotaVencida || faltaPapeles;
      });
    }

    if (filtroClub !== 'TODOS') {
      resultado = resultado.filter(s => normalizarClub(s.club) === filtroClub);
    }

    if (filtroDisciplina !== 'TODOS') {
      resultado = resultado.filter(s => normalizarDisciplina(s.disciplina) === filtroDisciplina);
    }

    if (ordenarAZ) {
      resultado.sort((a, b) => (a.nombre_apellido || '').localeCompare(b.nombre_apellido || ''));
    }

    return resultado;
  }, [socios, busqueda, filtroEstado, filtroClub, filtroDisciplina, ordenarAZ]);

  return {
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
    eliminarSocio
  };
}