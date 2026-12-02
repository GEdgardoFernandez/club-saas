import { useState, useEffect } from 'react';

export function useModalModificarSocio({
  socio,
  onClose,
  onSocioActualizado,
  clubConfig = null,
  plan = null,
}) {
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [dni, setDni] = useState('');
  const [email, setEmail] = useState('');
  const [telefono, setTelefono] = useState('');
  const [categoria, setCategoria] = useState('GENERAL');
  const [foto, setFoto] = useState('');

  const [estado, setEstado] = useState('DENEGADO');
  const [medioPago, setMedioPago] = useState('EFECTIVO');
  const [aptoMedico, setAptoMedico] = useState(false);
  const [aptoComportamiento, setAptoComportamiento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);

  const clubInicial = clubConfig?.slug || socio?.club || '';
  const [club, setClub] = useState(clubInicial);
  const [disciplina, setDisciplina] = useState('');
  const [rama, setRama] = useState('');
  const [disciplinaId, setDisciplinaId] = useState('');

  const [listaDisciplinas, setListaDisciplinas] = useState([]);

  const apiUrl =
    clubConfig?.apiUrl ||
    clubConfig?.api_url ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const planActivo = String(plan || clubConfig?.plan || 'AVANZADO').toUpperCase();
  const permiteDisciplinas = planActivo !== 'BASICO';

  useEffect(() => {
    if (!permiteDisciplinas) return;
    let cancelado = false;

    const cargarDisciplinas = async () => {
      try {
        const token = localStorage.getItem('token') || '';
        const params = clubConfig?.slug
          ? `?club=${encodeURIComponent(clubConfig.slug)}`
          : '';
        const res = await fetch(`${apiUrl}/disciplinas${params}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Error al traer disciplinas');
        const data = await res.json().catch(() => []);
        if (!cancelado) {
          setListaDisciplinas(Array.isArray(data) ? data : data?.disciplinas || []);
        }
      } catch (err) {
        if (!cancelado) {
          console.error('Error recuperando catálogo de disciplinas:', err);
        }
      }
    };

    cargarDisciplinas();
    return () => {
      cancelado = true;
    };
  }, [apiUrl, clubConfig?.slug, permiteDisciplinas]);

  useEffect(() => {
    if (!socio) return;

    const nombreCompleto = socio.nombre_apellido || socio.nombre || '';
    const partes = nombreCompleto.trim().split(/\s+/);
    const primerNombre = partes[0] || '';
    const restoApellido = partes.slice(1).join(' ') || socio.apellido || '';

    setNombre(primerNombre);
    setApellido(restoApellido);
    setDni(socio.dni || '');
    setEmail(socio.email || '');
    setTelefono(socio.telefono || '');
    setCategoria(socio.categoria || 'GENERAL');
    setFoto(socio.foto_url || socio.foto || '');

    setEstado(socio.estado || 'DENEGADO');
    setMedioPago(socio.medio_pago || 'EFECTIVO');
    setAptoMedico(Boolean(socio.apto_medico));
    setAptoComportamiento(Boolean(socio.apto_comportamiento));

    setClub(clubConfig?.slug || socio.club || '');
    setDisciplina(socio.disciplina || '');
    setRama(socio.rama || '');
    setDisciplinaId(socio.disciplina_id || '');
    setError(null);
  }, [socio, clubConfig?.slug]);

  const handleCambiarDisciplina = (nuevaDisciplina) => {
    setDisciplina(nuevaDisciplina);
    setRama(nuevaDisciplina === 'Vóley' ? rama || 'Masculino' : '');
    setDisciplinaId('');
  };

  const handleCambiarRama = (nuevaRama) => {
    setRama(nuevaRama);
    setDisciplinaId('');
  };

  const opcionesVoleyFiltradas = listaDisciplinas.filter(
    (d) =>
      d.nombre?.toLowerCase() === 'vóley' &&
      d.rama?.toLowerCase() === rama?.toLowerCase()
  );
  const opcionesNewcom = listaDisciplinas.filter(
    (d) => d.nombre?.toLowerCase() === 'newcom'
  );
  const opcionesGimnasio = listaDisciplinas.filter(
    (d) => d.nombre?.toLowerCase() === 'gimnasio'
  );

  const handleGuardar = async () => {
    if (!socio?.id) return { exito: false, mensaje: 'Socio inválido.' };
    setEnviando(true);
    setError(null);

    try {
      const token = localStorage.getItem('token') || '';
      const nombreApellidoUnido = `${nombre.trim()} ${apellido.trim()}`.trim();

      const payload = {
        nombre_apellido: nombreApellidoUnido,
        dni,
        email,
        telefono,
        categoria,
        ...(permiteDisciplinas ? { foto_url: foto } : {}),
        estado,
        medio_pago: medioPago,
        ...(permiteDisciplinas
          ? {
              apto_medico: aptoMedico,
              apto_comportamiento: aptoComportamiento,
              club: club || clubConfig?.slug || null,
              disciplina_id: disciplinaId || null,
              rama: rama || null,
            }
          : {}),
      };

      const response = await fetch(`${apiUrl}/socios/${socio.id}/`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || data.mensaje || 'Error al actualizar el socio');
      }

      if (typeof onSocioActualizado === 'function') {
        onSocioActualizado(data.socio || data);
      }
      if (typeof onClose === 'function') {
        onClose();
      }
      return { exito: true, data };
    } catch (err) {
      const msg = err?.message || 'Error al actualizar el socio';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setEnviando(false);
    }
  };

  return {
    nombre,
    setNombre,
    apellido,
    setApellido,
    dni,
    setDni,
    email,
    setEmail,
    telefono,
    setTelefono,
    categoria,
    setCategoria,
    foto,
    setFoto,
    estado,
    setEstado,
    medioPago,
    setMedioPago,
    aptoMedico,
    setAptoMedico,
    aptoComportamiento,
    setAptoComportamiento,
    enviando,
    error,
    handleGuardar,
    club,
    setClub,
    disciplina,
    handleCambiarDisciplina,
    rama,
    handleCambiarRama,
    disciplinaId,
    setDisciplinaId,
    opcionesVoleyFiltradas,
    opcionesNewcom,
    opcionesGimnasio,
  };
}