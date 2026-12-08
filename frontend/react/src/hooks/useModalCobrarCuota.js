import { useState } from 'react';

function calcularFechaVencimientoDefault(nombreDisciplina, plan = 'BASICO') {
  const hoy = new Date();
  const planClave = String(plan || 'BASICO').toUpperCase();
  const textoNormalizado = (nombreDisciplina || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const esVoley = planClave !== 'BASICO' && textoNormalizado.includes('voley');
  const diaVencimiento = esVoley ? 10 : 15;

  const fecha = new Date(hoy.getFullYear(), hoy.getMonth() + 1, diaVencimiento);
  return fecha.toISOString().split('T')[0];
}

export default function useModalCobrarCuota(
  onPagoRegistrado,
  { club = null, plan = null } = {}
) {
  const [dni, setDni] = useState('');
  const [socio, setSocio] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState(null);
  const [errorPago, setErrorPago] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const hoy = new Date();
  const fechaHoy = hoy.toISOString().split('T')[0];
  const planActivo = String(plan || club?.plan || 'BASICO').toUpperCase();
  const apiUrl =
    club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';

  const [formPago, setFormPago] = useState({
    monto: '',
    medio_pago: 'EFECTIVO',
    fecha_pago: fechaHoy,
    fecha_vencimiento: calcularFechaVencimientoDefault(null, planActivo),
  });

  const buscarSocio = async () => {
    const dniLimpio = dni.trim();
    if (!dniLimpio) return;

    setBuscando(true);
    setErrorBusqueda(null);
    setErrorPago(null);
    setSocio(null);

    try {
      const headers = {
        Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
      };
      const params = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';

      const res = await fetch(`${apiUrl}/socios/buscar/${dniLimpio}${params}`, {
        headers,
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setErrorBusqueda(data.error || 'Socio no encontrado');
        return;
      }

      let socioEncontrado = Array.isArray(data) ? data[0] : data?.socio || data;

      if (!socioEncontrado?.id) {
        const resSocios = await fetch(`${apiUrl}/socios/${params}`, { headers });
        const listaSocios = await resSocios.json().catch(() => []);
        const arreglo = Array.isArray(listaSocios)
          ? listaSocios
          : listaSocios?.socios || [];
        socioEncontrado = arreglo.find((s) => String(s.dni) === dniLimpio);
      }

      if (!socioEncontrado) {
        setErrorBusqueda('Socio no encontrado');
        return;
      }

      setSocio(socioEncontrado);
      setFormPago((prev) => ({
        ...prev,
        monto:
          socioEncontrado.monto_sugerido !== null &&
          socioEncontrado.monto_sugerido !== undefined
            ? String(socioEncontrado.monto_sugerido)
            : prev.monto,
        fecha_vencimiento: calcularFechaVencimientoDefault(
          socioEncontrado.disciplina,
          planActivo
        ),
      }));
    } catch {
      setErrorBusqueda('Error al conectar con el servidor');
    } finally {
      setBuscando(false);
    }
  };

  const handleChangePago = (e) => {
    const { name, value } = e.target;
    setFormPago((prev) => ({ ...prev, [name]: value }));
  };

  const calcularMesCuota = (fechaPagoStr) => {
    if (!fechaPagoStr) return null;
    return fechaPagoStr.slice(0, 7);
  };

  const handleCobrar = async () => {
    if (!socio) return { exito: false, mensaje: 'Seleccioná un socio primero.' };
    setErrorPago(null);

    const montoNumerico = Number(formPago.monto);
    if (!formPago.monto || Number.isNaN(montoNumerico) || montoNumerico <= 0) {
      const msg = 'Ingresá un monto válido.';
      setErrorPago(msg);
      return { exito: false, mensaje: msg };
    }

    setEnviando(true);
    try {
      const res = await fetch(`${apiUrl}/pagos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
        },
        body: JSON.stringify({
          socio_id: socio.id,
          monto: montoNumerico,
          medio_pago: formPago.medio_pago,
          fecha_pago: formPago.fecha_pago,
          fecha_vencimiento: formPago.fecha_vencimiento,
          mes: calcularMesCuota(formPago.fecha_pago),
          ...(club?.slug ? { club: club.slug } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Error al registrar el pago');
      }

      if (typeof onPagoRegistrado === 'function') {
        onPagoRegistrado(data.socio || data);
      }
      resetModal();
      return { exito: true, data };
    } catch (err) {
      const msg = err?.message || 'Error al registrar el pago';
      setErrorPago(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setEnviando(false);
    }
  };

  const resetModal = () => {
    setDni('');
    setSocio(null);
    setErrorBusqueda(null);
    setErrorPago(null);
    setFormPago({
      monto: '',
      medio_pago: 'EFECTIVO',
      fecha_pago: fechaHoy,
      fecha_vencimiento: calcularFechaVencimientoDefault(null, planActivo),
    });
  };

  return {
    dni,
    setDni,
    socio,
    buscando,
    errorBusqueda,
    errorPago,
    formPago,
    handleChangePago,
    buscarSocio,
    handleCobrar,
    enviando,
    resetModal,
  };
}