import { useState, useMemo, useCallback } from 'react';
import { apiFetch } from '../services/api';
import { obtenerPermisosPlan } from '../config/planes';

function calcularFechaVencimientoDefault(nombreDisciplina, planCodigo = 'BASICO') {
  const hoy = new Date();
  const textoNormalizado = (nombreDisciplina || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const esVoley = planCodigo !== 'BASICO' && textoNormalizado.includes('voley');
  const diaVencimiento = esVoley ? 10 : 15;

  const fecha = new Date(hoy.getFullYear(), hoy.getMonth() + 1, diaVencimiento);
  return fecha.toISOString().split('T')[0];
}

export default function useModalCobrarCuota(
  onPagoRegistrado,
  { club = null, plan = null } = {}
) {
  const permisos = useMemo(() => obtenerPermisosPlan(club, plan), [club, plan]);

  const [dni, setDni] = useState('');
  const [socio, setSocio] = useState(null);
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState(null);
  const [errorPago, setErrorPago] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const hoy = new Date();
  const fechaHoy = hoy.toISOString().split('T')[0];

  const [formPago, setFormPago] = useState({
    monto: '',
    medio_pago: permisos.mediosPago[0] || 'EFECTIVO',
    fecha_pago: fechaHoy,
    fecha_vencimiento: calcularFechaVencimientoDefault(null, permisos.codigo),
  });

  const buscarSocio = useCallback(
    async (dniOverride = null) => {
      // Ignora el objeto evento de React si se llama directo desde onClick={buscarSocio}
      const esDniValido =
        typeof dniOverride === 'string' || typeof dniOverride === 'number';
      const dniLimpio = String(esDniValido ? dniOverride : dni).trim();
      if (!dniLimpio) return;

      if (esDniValido) {
        setDni(dniLimpio);
      }

      setBuscando(true);
      setErrorBusqueda(null);
      setErrorPago(null);
      setSocio(null);

      try {
        const data = await apiFetch(`/socios/buscar/${encodeURIComponent(dniLimpio)}`, {
          club,
        });

        let socioEncontrado = Array.isArray(data) ? data[0] : data?.socio || data;

        if (!socioEncontrado?.id) {
          const listaSocios = await apiFetch('/socios', { club });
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
              : '',
          medio_pago: permisos.mediosPago.includes(prev.medio_pago)
            ? prev.medio_pago
            : permisos.mediosPago[0] || 'EFECTIVO',
          fecha_vencimiento: calcularFechaVencimientoDefault(
            socioEncontrado.disciplina,
            permisos.codigo
          ),
        }));
      } catch (err) {
        setErrorBusqueda(err?.message || 'Socio no encontrado');
      } finally {
        setBuscando(false);
      }
    },
    [dni, club, permisos.mediosPago, permisos.codigo]
  );

  const handleChangePago = (e) => {
    const { name, value } = e.target;
    setFormPago((prev) => ({ ...prev, [name]: value }));
  };

  const calcularMesCuota = (fechaPagoStr) => {
    if (!fechaPagoStr) return null;
    return fechaPagoStr.slice(0, 7);
  };

  const resetModal = useCallback(() => {
    setDni('');
    setSocio(null);
    setErrorBusqueda(null);
    setErrorPago(null);
    setFormPago({
      monto: '',
      medio_pago: permisos.mediosPago[0] || 'EFECTIVO',
      fecha_pago: fechaHoy,
      fecha_vencimiento: calcularFechaVencimientoDefault(null, permisos.codigo),
    });
  }, [permisos.mediosPago, permisos.codigo, fechaHoy]);

  const handleCobrar = async () => {
    if (!socio) return { exito: false, mensaje: 'Seleccioná un socio primero.' };
    setErrorPago(null);

    const montoNumerico = Number(formPago.monto);
    if (formPago.monto === '' || Number.isNaN(montoNumerico) || montoNumerico < 0) {
      const msg = 'Ingresá un monto válido (0 o mayor).';
      setErrorPago(msg);
      return { exito: false, mensaje: msg };
    }

    const medioFinal = permisos.mediosPago.includes(formPago.medio_pago)
      ? formPago.medio_pago
      : permisos.mediosPago[0] || 'EFECTIVO';

    setEnviando(true);
    try {
      const data = await apiFetch('/pagos', {
        method: 'POST',
        club,
        body: {
          socio_id: socio.id,
          monto: montoNumerico,
          medio_pago: medioFinal,
          fecha_pago: formPago.fecha_pago,
          fecha_vencimiento: formPago.fecha_vencimiento,
          mes: calcularMesCuota(formPago.fecha_pago),
          ...(club?.slug ? { club: club.slug } : {}),
        },
      });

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

  const esCategoriaExenta =
    socio !== null &&
    socio.monto_sugerido !== null &&
    socio.monto_sugerido !== undefined &&
    Number(socio.monto_sugerido) === 0;

  return {
    dni,
    setDni,
    socio,
    buscando,
    errorBusqueda,
    errorPago,
    formPago,
    permisos,
    esCategoriaExenta,
    handleChangePago,
    buscarSocio,
    handleCobrar,
    enviando,
    resetModal,
  };
}