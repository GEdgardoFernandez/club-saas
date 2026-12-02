import { useState, useEffect } from 'react';

export default function useModalNuevoSocio(onSocioCreado, onClose, isOpen) {
  // ── A. CONTROL DE SEGURIDAD CENTRALIZADO ──
  const token = localStorage.getItem('token');
  let rolUsuario = 'recepcionista';
  let nombreUsuario = '';

  if (token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(window.atob(base64));
      
      rolUsuario = payload.role ? payload.role.toLowerCase().trim() : 'recepcionista';
      nombreUsuario = payload.sub ? payload.sub.toLowerCase().trim() : '';
    } catch (error) {
      console.error('Error decodificando el token en el Hook:', error);
    }
  }
  
  const esAdmin = rolUsuario === 'admin' || rolUsuario === 'administrador' || nombreUsuario === 'administrador';

  // ── B. CATÁLOGO DE DISCIPLINAS (Base de Datos) ──
  const [listaDisciplinas, setListaDisciplinas] = useState([]);

  // Traer las disciplinas de la DB de manera fresca cada vez que se abre el modal
  useEffect(() => {
    if (isOpen) {
      const cargarDisciplinas = async () => {
        try {
          const response = await fetch(import.meta.env.VITE_API_URL + '/disciplinas', {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
          });
          if (!response.ok) throw new Error('Error al traer disciplinas');
          const data = await response.json();
          setListaDisciplinas(data);
        } catch (error) {
          console.error('❌ Error recuperando catálogo de disciplinas:', error);
        }
      };
      cargarDisciplinas();
    }
  }, [isOpen]);

  // ── C. ESTADO INICIAL DEL FORMULARIO ──
  const estadoInicial = {
    nombre: '',
    dni: '',
    fecha_nacimiento: '',
    email: '',
    telefono: '',
    foto_url: '', // 📷 Guardará el string "data:image/jpeg;base64,..." de la webcam
    club: 'codeba',
    disciplina: '',         // Actividad principal: 'Vóley', 'Newcom', 'Gimnasio'
    rama: '',               // 'Masculino', 'Femenino'
    disciplina_id: '',      // 🔑 EL ID REAL que vincula la variante de la DB con el Socio
    tipo_socio: 'REGULAR',
    apto_medico: false,
    apto_comportamiento: false,
  };

  const [formData, setFormData] = useState(estadoInicial);
  const [loading, setLoading] = useState(false);

  // Limpiar el formulario de manera segura al cerrar/abrir
  useEffect(() => {
    if (!isOpen) {
      setFormData(estadoInicial);
    }
  }, [isOpen]);

  // ── D. FILTRADO RECOLECTADO EN MEMORIA (Derivado del Estado) ──
  const opcionesGimnasio = listaDisciplinas.filter(d => d.nombre.toLowerCase() === 'gimnasio');
  const opcionesNewcom = listaDisciplinas.filter(d => d.nombre.toLowerCase() === 'newcom');
  const opcionesVoleyFiltradas = listaDisciplinas.filter(
    d => d.nombre.toLowerCase() === 'vóley' && d.rama?.toLowerCase() === formData.rama?.toLowerCase()
  );

  // ── E. MANEJADORES DE EVENTOS (HANDLERS) ──
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    
    setFormData((prev) => {
      // 🌟 OPTIMIZACIÓN DE TIPOS: Si es el ID de la disciplina, lo casteamos a entero nativo al toque
      let valorFinal = type === 'checkbox' ? checked : value;
      if (name === 'disciplina_id' && value !== '') {
        valorFinal = Number(value);
      }

      let nuevoEstado = {
        ...prev,
        [name]: valorFinal,
      };

      // 🎛️ CONTROL EN CASCADA: Si cambia la actividad principal, reseteamos selectores dependientes
      if (name === 'disciplina') {
        nuevoEstado.rama = value === 'Vóley' ? 'Masculino' : ''; // Pre-seleccionamos Masculino solo si es Vóley
        nuevoEstado.disciplina_id = ''; // Obligamos a elegir una variante nueva
      }

      // Si cambia la rama en Vóley, limpiamos el ID final para evitar errores cruzados
      if (name === 'rama') {
        nuevoEstado.disciplina_id = '';
      }

      return nuevoEstado;
    });
  };

  // 🌟 NUEVO MANEJADOR EXCLUSIVO PARA LA WEBCAM:
  // Inyecta directamente la cadena Base64 en la propiedad 'foto_url' sin pasar por inputs de formulario
  const setFotoWebcam = (base64Data) => {
    setFormData((prev) => ({
      ...prev,
      foto_url: base64Data
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.disciplina_id) {
      alert('⚠️ Por favor, seleccioná una categoría o plan válido para la disciplina.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(import.meta.env.VITE_API_URL + '/socios/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        const dataError = await response.json().catch(() => ({}));
        throw new Error(dataError.error || 'Error en el servidor al impactar la DB');
      }

      const data = await response.json();
      alert(`🚀 ¡Socio guardado con éxito! Número asignado: ${data.socio.numero_socio}`);
      setFormData(estadoInicial);
      onSocioCreado(data.socio);
      onClose();
    } catch (error) {
      console.error('Error detallado en la petición:', error);
      alert(`❌ ${error.message}`);
    } finally { 
      setLoading(false);
    }
  };  

  return { 
    formData, 
    handleChange,
    setFotoWebcam, // 🌟 EXPUETO: Para que el modal ejecute esta función tras capturar con la cámara
    handleSubmit, 
    loading, 
    esAdmin,
    opcionesGimnasio, 
    opcionesNewcom, 
    opcionesVoleyFiltradas 
  };
}