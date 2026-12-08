import { useState, useEffect, useMemo } from 'react';

export default function useModalNuevoSocio(
  onSocioCreado,
  onClose,
  isOpen,
  { club = null, plan = null } = {}
) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  let rolUsuario = 'recepcionista';
  let nombreUsuario = '';

  if (token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      rolUsuario = payload.role ? String(payload.role).toLowerCase().trim() : 'recepcionista';
      nombreUsuario = payload.sub ? String(payload.sub).toLowerCase().trim() : '';
    } catch (err) {
      console.error('Error decodificando el token en el Hook:', err);
    }
  }

  const esAdmin =
    rolUsuario === 'admin' ||
    rolUsuario === 'administrador' ||
    nombreUsuario === 'administrador';

  const apiUrl =
    club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const planActivo = String(plan || club?.plan || 'BASICO').toUpperCase();
  const permiteDisciplinas = planActivo !== 'BASICO';

  const [listaDisciplinas, setListaDisciplinas] = useState([]);
  const [cargandoDisciplinas, setCargandoDisciplinas] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen || !permiteDisciplinas) return;
    let cancelado = false;

    const cargarDisciplinas = async () => {
      setCargandoDisciplinas(true);
      try {
        const params = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';
        const response = await fetch(`${apiUrl}/disciplinas${params}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
          },
        });
        if (!response.ok) throw new Error('Error al traer disciplinas');
        const data = await response.json().catch(() => []);
        if (!cancelado) {
          setListaDisciplinas(Array.isArray(data) ? data : data?.disciplinas || []);
        }
      } catch (err) {
        if (!cancelado) {
          console.error('Error recuperando catálogo de disciplinas:', err);
        }
      } finally {
        if (!cancelado) setCargandoDisciplinas(false);
      }
    };

    cargarDisciplinas();
    return () => {
      cancelado = true;
    };
  }, [isOpen, apiUrl, club?.slug, permiteDisciplinas]);

  const estadoInicial = useMemo(
    () => ({
      nombre: '',
      dni: '',
      fecha_nacimiento: '',
      email: '',
      telefono: '',
      foto_url: '',
      club: club?.slug || '',
      disciplina: '',
      rama: '',
      disciplina_id: '',
      tipo_socio: 'REGULAR',
      apto_medico: false,
      apto_comportamiento: false,
    }),
    [club?.slug]
  );

  const [formData, setFormData] = useState(estadoInicial);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setFormData(estadoInicial);
      setError(null);
    }
  }, [isOpen, estadoInicial]);

  // Nombres únicos de disciplinas/actividades cargadas en el club (ej. Vóley, Gimnasio, Newcom, Básquet, etc.)
  const nombresDisciplinas = useMemo(() => {
    const unicos = new Set();
    listaDisciplinas.forEach((d) => {
      if (d?.nombre) unicos.add(d.nombre.trim());
    });
    return Array.from(unicos);
  }, [listaDisciplinas]);

  // Registros correspondientes a la disciplina seleccionada
  const registrosDeDisciplina = useMemo(() => {
    if (!formData.disciplina) return [];
    const buscado = formData.disciplina.trim().toLowerCase();
    return listaDisciplinas.filter(
      (d) => (d.nombre || '').trim().toLowerCase() === buscado
    );
  }, [listaDisciplinas, formData.disciplina]);

  // Ramas disponibles para esa disciplina (vacío si la disciplina no usa ramas, como Gimnasio)
  const ramasDisponibles = useMemo(() => {
    const ramas = new Set();
    registrosDeDisciplina.forEach((d) => {
      if (d.rama && String(d.rama).trim()) {
        ramas.add(String(d.rama).trim());
      }
    });
    return Array.from(ramas);
  }, [registrosDeDisciplina]);

  // Opciones finales (categorías o planes de gimnasio) filtradas por rama si corresponde
  const opcionesFiltradas = useMemo(() => {
    if (ramasDisponibles.length > 0) {
      if (!formData.rama) return [];
      const ramaBuscada = formData.rama.trim().toLowerCase();
      return registrosDeDisciplina.filter(
        (d) => (d.rama || '').trim().toLowerCase() === ramaBuscada
      );
    }
    return registrosDeDisciplina;
  }, [registrosDeDisciplina, ramasDisponibles, formData.rama]);

  const disciplinaSeleccionadaObj = useMemo(() => {
    if (!formData.disciplina_id) return null;
    return (
      listaDisciplinas.find((d) => Number(d.id) === Number(formData.disciplina_id)) || null
    );
  }, [listaDisciplinas, formData.disciplina_id]);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFormData((prev) => {
      let valorFinal = type === 'checkbox' ? checked : value;
      if (name === 'disciplina_id' && value !== '') {
        valorFinal = Number(value);
      }

      const nuevoEstado = {
        ...prev,
        [name]: valorFinal,
      };

      if (name === 'disciplina') {
        const registros = listaDisciplinas.filter(
          (d) => (d.nombre || '').trim().toLowerCase() === value.trim().toLowerCase()
        );
        const ramas = Array.from(
          new Set(registros.map((d) => (d.rama || '').trim()).filter(Boolean))
        );
        nuevoEstado.rama = ramas.length === 1 ? ramas[0] : '';
        // Si solo existe una opción sin ramas, la autoselecciona
        if (ramas.length === 0 && registros.length === 1) {
          nuevoEstado.disciplina_id = registros[0].id;
        } else {
          nuevoEstado.disciplina_id = '';
        }
      }

      if (name === 'rama') {
        nuevoEstado.disciplina_id = '';
      }

      return nuevoEstado;
    });
  };

  const setFotoWebcam = (base64Data) => {
    if (!permiteDisciplinas) return;
    setFormData((prev) => ({
      ...prev,
      foto_url: base64Data,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (permiteDisciplinas && !formData.disciplina_id) {
      const msg = 'Seleccioná una actividad y categoría o plan válido.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    setLoading(true);
    try {
      const payload = {
        ...formData,
        ...(club?.slug ? { club: club.slug } : {}),
        ...(club?.id ? { club_id: club.id } : {}),
        ...(permiteDisciplinas
          ? {
              categoria: disciplinaSeleccionadaObj?.categoria || null,
              plan_gimnasio: disciplinaSeleccionadaObj?.plan || null,
            }
          : {
              disciplina: null,
              disciplina_id: null,
              rama: null,
              categoria: null,
              plan_gimnasio: null,
              foto_url: '',
              apto_medico: false,
              apto_comportamiento: false,
            }),
      };

      const response = await fetch(`${apiUrl}/socios`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || data.mensaje || 'Error al registrar el socio');
      }

      setFormData(estadoInicial);
      if (typeof onSocioCreado === 'function') {
        onSocioCreado(data.socio || data);
      }
      if (typeof onClose === 'function') {
        onClose();
      }
      return { exito: true, data };
    } catch (err) {
      const msg = err?.message || 'Error al registrar el socio';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  return {
    formData,
    handleChange,
    setFotoWebcam,
    handleSubmit,
    loading,
    cargandoDisciplinas,
    error,
    esAdmin,
    nombresDisciplinas,
    ramasDisponibles,
    opcionesFiltradas,
    disciplinaSeleccionadaObj,
  };
}