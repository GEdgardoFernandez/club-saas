import { useState } from 'react';

const PRECIOS_DEFAULT = {
  local: 1000,
  visitante: 2000,
};

export const useVentaEntradas = ({ club = null, plan = null } = {}) => {
  const [tipo, setTipo] = useState(null); // 'local' o 'visitante'
  const [dni, setDni] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [loading, setLoading] = useState(false);
  const [datosSocio, setDatosSocio] = useState(null);
  const [error, setError] = useState(null);

  const apiUrl =
    club?.apiUrl || club?.api_url || import.meta.env.VITE_API_URL || 'http://localhost:5000';
  const planActivo = String(plan || club?.plan || 'AVANZADO').toUpperCase();
  const permiteEntradas = planActivo !== 'BASICO';

  const PRECIOS = {
    local: Number(club?.preciosEntradas?.local ?? PRECIOS_DEFAULT.local),
    visitante: Number(club?.preciosEntradas?.visitante ?? PRECIOS_DEFAULT.visitante),
  };

  const verificarSocio = async () => {
    if (!dni.trim()) {
      return { exito: false, mensaje: 'Ingresá un DNI para verificar.' };
    }

    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token') || '';
      const params = club?.slug ? `?club=${encodeURIComponent(club.slug)}` : '';
      const res = await fetch(`${apiUrl}/socios/buscar/${dni.trim()}${params}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      const data = await res.json().catch(() => ({}));

      if (res.ok && (data.valido || data.id || data.socio)) {
        const socioInfo = data.socio || data;
        setDatosSocio(socioInfo);
        return { exito: true, socio: socioInfo };
      }

      setDatosSocio(null);
      const msg = data.error || 'Socio no encontrado o inactivo.';
      setError(msg);
      return { exito: false, mensaje: msg };
    } catch {
      const msg = 'Error de red al verificar el socio.';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  const imprimirTicket = (data) => {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent('ticket:imprimir', { detail: data }));
    }
  };

  const procesarVenta = async (metodo) => {
    setError(null);

    if (!permiteEntradas) {
      const msg = 'La venta de entradas requiere Plan Intermedio o superior.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (!tipo || !PRECIOS[tipo]) {
      const msg = 'Seleccioná un tipo de entrada válido.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    const total = Number(cantidad || 1) * PRECIOS[tipo];
    const payload = {
      tipo,
      dni: dni.trim(),
      cantidad: Number(cantidad || 1),
      total,
      metodo,
      ...(club?.slug ? { club: club.slug } : {}),
      ...(club?.id ? { club_id: club.id } : {}),
    };

    try {
      setLoading(true);
      const token = localStorage.getItem('token') || '';
      const res = await fetch(`${apiUrl}/ventas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Error al procesar la venta');
      }

      imprimirTicket(payload);
      return { exito: true, data, ticket: payload };
    } catch (err) {
      const msg = err?.message || 'Error al procesar el pago.';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  return {
    tipo,
    setTipo,
    dni,
    setDni,
    cantidad,
    setCantidad,
    loading,
    error,
    datosSocio,
    PRECIOS,
    permiteEntradas,
    verificarSocio,
    procesarVenta,
  };
};