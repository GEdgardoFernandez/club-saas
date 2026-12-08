import { useState, useEffect, useMemo } from 'react';
import { apiFetch } from '../services/api';
import { obtenerPermisosPlan } from '../config/planes';

export const useVentaEntradas = (
  isOpen,
  onClose,
  onVentaExitosa,
  { club = null, plan = null } = {}
) => {
  const permisos = useMemo(() => obtenerPermisosPlan(club, plan), [club, plan]);

  const initialForm = useMemo(
    () => ({
      tipo_evento: '',
      cantidad: 1,
      precio_unitario: '',
      metodo_pago: permisos.mediosPago[0] || 'EFECTIVO',
      comprador_nombre: '',
      comprador_dni: '',
      comprador_email: '',
    }),
    [permisos.mediosPago]
  );

  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setFormData(initialForm);
      setError(null);
    }
  }, [isOpen, initialForm]);

  const totalCalculado = useMemo(() => {
    const cant = Number(formData.cantidad) || 0;
    const precio = Number(formData.precio_unitario) || 0;
    return cant > 0 && precio >= 0 ? cant * precio : 0;
  }, [formData.cantidad, formData.precio_unitario]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    setError(null);

    if (!permisos.ventaEntradas) {
      const msg = 'La venta de entradas requiere Plan Intermedio o superior.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    const cantidad = parseInt(formData.cantidad, 10);
    const precioUnitario = parseFloat(formData.precio_unitario);

    if (!formData.tipo_evento.trim()) {
      const msg = 'Ingresá el nombre del evento o jornada.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (Number.isNaN(cantidad) || cantidad < 1) {
      const msg = 'La cantidad debe ser al menos 1.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    if (Number.isNaN(precioUnitario) || precioUnitario <= 0) {
      const msg = 'Ingresá un precio unitario válido mayor a 0.';
      setError(msg);
      return { exito: false, mensaje: msg };
    }

    const metodoFinal = permisos.mediosPago.includes(formData.metodo_pago)
      ? formData.metodo_pago
      : permisos.mediosPago[0] || 'EFECTIVO';

    setLoading(true);
    try {
      const data = await apiFetch('/ventas/entradas', {
        method: 'POST',
        club,
        body: {
          tipo_evento: formData.tipo_evento.trim(),
          cantidad,
          precio_unitario: precioUnitario,
          metodo_pago: metodoFinal,
          comprador_nombre: formData.comprador_nombre.trim() || null,
          comprador_dni: formData.comprador_dni.trim() || null,
          comprador_email: formData.comprador_email.trim() || null,
        },
      });

      if (typeof onVentaExitosa === 'function') {
        onVentaExitosa(data);
      }

      if (typeof onClose === 'function' && !data?.init_point) {
        onClose();
      }

      return { exito: true, data };
    } catch (err) {
      const msg = err?.message || 'Error al registrar la venta de entradas';
      setError(msg);
      return { exito: false, mensaje: msg };
    } finally {
      setLoading(false);
    }
  };

  return {
    formData,
    loading,
    error,
    permisos,
    totalCalculado,
    handleChange,
    handleSubmit,
  };
};