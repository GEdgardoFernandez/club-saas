import { useState, useEffect } from 'react';

export function useModalModificarSocio({ socio, onClose, onSocioActualizado }) {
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

    // 🌟 NUEVO: club, disciplina, rama y el id de la variante (Vóley/Newcom/Gimnasio)
    const [club, setClub] = useState('codeba');
    const [disciplina, setDisciplina] = useState('');
    const [rama, setRama] = useState('');
    const [disciplinaId, setDisciplinaId] = useState('');

    // 🌟 Catálogo completo de disciplinas (para armar los selects dependientes)
    const [listaDisciplinas, setListaDisciplinas] = useState([]);

    useEffect(() => {
        const cargarDisciplinas = async () => {
            try {
                const token = localStorage.getItem('token');
                const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000';
                const res = await fetch(`${API_URL}/disciplinas`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (!res.ok) throw new Error('Error al traer disciplinas');
                const data = await res.json();
                setListaDisciplinas(data);
            } catch (error) {
                console.error('❌ Error recuperando catálogo de disciplinas:', error);
            }
        };
        cargarDisciplinas();
    }, []);

    useEffect(() => {
        if (socio) {
            const nombreCompleto = socio.nombre_apellido || socio.nombre || '';
            const partes = nombreCompleto.trim().split(' ');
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
            setAptoMedico(!!socio.apto_medico);
            setAptoComportamiento(!!socio.apto_comportamiento);

            // 🌟 NUEVO: precargamos club, disciplina, rama y disciplina_id actuales
            setClub((socio.club || 'codeba').toLowerCase());
            setDisciplina(socio.disciplina || '');
            setRama(socio.rama || '');
            setDisciplinaId(socio.disciplina_id || '');
        }
    }, [socio]);

    // Al cambiar de disciplina, reseteamos rama/variante para obligar a elegir de nuevo
    const handleCambiarDisciplina = (nuevaDisciplina) => {
        setDisciplina(nuevaDisciplina);
        setRama(nuevaDisciplina === 'Vóley' ? (rama || 'Masculino') : '');
        setDisciplinaId('');
    };

    const handleCambiarRama = (nuevaRama) => {
        setRama(nuevaRama);
        setDisciplinaId('');
    };

    // 🏷️ Opciones filtradas del catálogo, igual que en Nuevo Socio
    const opcionesVoleyFiltradas = listaDisciplinas.filter(
        d => d.nombre?.toLowerCase() === 'vóley' && d.rama?.toLowerCase() === rama?.toLowerCase()
    );
    const opcionesNewcom = listaDisciplinas.filter(d => d.nombre?.toLowerCase() === 'newcom');
    const opcionesGimnasio = listaDisciplinas.filter(d => d.nombre?.toLowerCase() === 'gimnasio');

    const handleGuardar = async () => {
        setEnviando(true);
        try {
            const token = localStorage.getItem('token');
            const nombreApellidoUnido = `${nombre.trim()} ${apellido.trim()}`.trim();
            const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000';

            const response = await fetch(`${API_URL}/socios/${socio.id}/`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    nombre_apellido: nombreApellidoUnido,
                    dni,
                    email,
                    telefono,
                    categoria,
                    foto_url: foto,
                    estado,
                    medio_pago: medioPago,
                    apto_medico: aptoMedico,
                    apto_comportamiento: aptoComportamiento,
                    // 🌟 NUEVO
                    club,
                    disciplina_id: disciplinaId || null,
                    rama: rama || null
                })
            });

            if (!response.ok) {
                const dataError = await response.json().catch(() => ({}));
                throw new Error(dataError.error || 'Error al actualizar el socio');
            }

            if (typeof onSocioActualizado === 'function') {
                onSocioActualizado();
            }
            onClose();
        } catch (error) {
            alert(error.message);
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
        handleGuardar,
        // 🌟 NUEVO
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
        opcionesGimnasio
    };
}