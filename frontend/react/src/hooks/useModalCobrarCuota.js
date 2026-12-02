import { useState } from 'react';

// 📅 Calcula la fecha de vencimiento del próximo mes, con un día FIJO
// (no "el mismo día que hoy" como estaba antes, que era un bug).
// Regla de negocio: Voley vence el día 10. El resto, el día 15.
function calcularFechaVencimientoDefault(nombreDisciplina) {
  const hoy = new Date();
  // 🔤 Normalizamos quitando tildes (la base tiene "Vóley" con tilde,
  // por eso antes nunca coincidía con el texto plano "voley")
  const textoNormalizado = (nombreDisciplina || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const esVoley = textoNormalizado.includes('voley');
  const diaVencimiento = esVoley ? 10 : 15;

  // Mes que viene, con el día fijo que corresponda
  const fecha = new Date(hoy.getFullYear(), hoy.getMonth() + 1, diaVencimiento);
  return fecha.toISOString().split('T')[0];
}

export default function useModalCobrarCuota(onPagoRegistrado) {
  const [dni, setDni] = useState('');
  const [socio, setSocio] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Fecha de hoy formateada para el input
  const hoy = new Date();
  const fechaHoy = hoy.toISOString().split('T')[0];

  // Fecha de vencimiento por defecto — día 15 (o 10 si es Voley, se ajusta
  // más abajo apenas se encuentra al socio y sabemos su disciplina real)
  const [formPago, setFormPago] = useState({
    monto: '',
    medio_pago: 'EFECTIVO',
    fecha_pago: fechaHoy,
    fecha_vencimiento: calcularFechaVencimientoDefault(null)
  });

  const buscarSocio = async () => {
    if (!dni.trim()) return;
    setBuscando(true);
    setErrorBusqueda(null);
    setSocio(null);
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/socios/buscar/${dni}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorBusqueda('Socio no encontrado');
        return;
      }
      setSocio(data);

      // Buscamos los datos completos del socio
      const resSocios = await fetch(`${import.meta.env.VITE_API_URL}/socios/`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });
      const socios = await resSocios.json();
      const socioEncontrado = socios.find(s => s.dni === dni);
      if (!socioEncontrado) {
        setErrorBusqueda('Socio no encontrado');
        return;
      }
      setSocio(socioEncontrado);

      // 🏐 Ajustamos la fecha de vencimiento default según la disciplina real del socio
      // (en el modelo Socio, "disciplina" ya es el texto plano, ej: "Voley" — no un objeto)
      const nombreDisciplina = socioEncontrado.disciplina;
      setFormPago(prev => ({
        ...prev,
        fecha_vencimiento: calcularFechaVencimientoDefault(nombreDisciplina)
      }));
    } catch {
      setErrorBusqueda('Error al conectar con el servidor');
    } finally {
      setBuscando(false);
    }
  };

  const handleChangePago = (e) => {
    const { name, value } = e.target;
    setFormPago(prev => ({ ...prev, [name]: value }));
  };

  // 🧮 "mes" de la cuota para el historial de pagos, en formato YYYY-MM,
  // derivado de la fecha de pago elegida.
  const calcularMesCuota = (fechaPagoStr) => {
    if (!fechaPagoStr) return null;
    return fechaPagoStr.slice(0, 7); // "2026-09-25" -> "2026-09"
  };

  const handleCobrar = async () => {
    if (!socio) return;

    const montoNumerico = Number(formPago.monto);
    if (!formPago.monto || Number.isNaN(montoNumerico) || montoNumerico <= 0) {
      alert('⚠️ Ingresá un monto válido');
      return;
    }

    setEnviando(true);
    try {
      // 🔁 Antes esto pegaba contra PUT /socios/{id} y armaba el estado a
      // mano desde el front. Ese endpoint no recalculaba nada ni dejaba
      // registro del pago. Ahora usamos POST /pagos, que crea la Cuota
      // y llama a socio.actualizar_estado() en el backend.
      const res = await fetch(`${import.meta.env.VITE_API_URL}/pagos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          socio_id: socio.id,
          monto: montoNumerico,
          medio_pago: formPago.medio_pago,
          fecha_pago: formPago.fecha_pago,
          fecha_vencimiento: formPago.fecha_vencimiento,
          mes: calcularMesCuota(formPago.fecha_pago)
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error desconocido');

      alert('✅ Pago registrado correctamente');
      if (typeof onPagoRegistrado === 'function') onPagoRegistrado(data.socio);
      resetModal();
    } catch (err) {
      alert(`❌ Error al registrar el pago: ${err.message}`);
    } finally {
      setEnviando(false);
    }
  };

  const resetModal = () => {
    setDni('');
    setSocio(null);
    setErrorBusqueda(null);
    setFormPago({
      monto: '',
      medio_pago: 'EFECTIVO',
      fecha_pago: fechaHoy,
      fecha_vencimiento: calcularFechaVencimientoDefault(null)
    });
  };

  return {
    dni, setDni,
    socio,
    buscando,
    errorBusqueda,
    formPago,
    handleChangePago,
    buscarSocio,
    handleCobrar,
    enviando,
    resetModal
  };
}