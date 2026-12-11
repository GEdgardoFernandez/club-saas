import { useState, useEffect, useCallback } from 'react';
import { apiFetch } from '../services/api';

const PRECIOS_INICIALES = {
  local: 3000,
  visitante: 5000,
};

function imprimirTicketEntrada({ club, entrada, datosSocio, identificador }) {
  if (typeof document === 'undefined') return;

  const nombreClub = club?.nombre || 'Institución';
  const fechaStr = new Date().toLocaleString('es-AR');
  const tipoLabel = entrada.tipo === 'local' ? 'LOCAL (SOCIO)' : 'VISITANTE';
  const titular =
    entrada.tipo === 'local' && datosSocio
      ? `${datosSocio.nombre_apellido} (DNI: ${datosSocio.dni})`
      : identificador;

  const html = `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Ticket Entrada #${entrada.id || ''}</title>
        <style>
          body { font-family: monospace; padding: 12px; color: #0f172a; margin: 0; }
          .center { text-align: center; }
          .line { border-top: 1px dashed #64748b; margin: 8px 0; }
          .row { display: flex; justify-content: space-between; margin: 4px 0; font-size: 13px; }
          .total { font-size: 16px; font-weight: bold; margin-top: 6px; }
        </style>
      </head>
      <body>
        <div class="center">
          <strong>${nombreClub.toUpperCase()}</strong><br/>
          <span>COMPROBANTE DE ENTRADA</span><br/>
          <small>${fechaStr}</small>
        </div>
        <div class="line"></div>
        <div class="row"><span>Ticket N°:</span><span>#${entrada.id || '—'}</span></div>
        <div class="row"><span>Sector:</span><span>${tipoLabel}</span></div>
        <div class="row"><span>Titular:</span><span>${titular}</span></div>
        <div class="row"><span>Cantidad:</span><span>${entrada.cantidad}</span></div>
        <div class="row"><span>Precio unit.:</span><span>$${Number(entrada.precio_unitario).toLocaleString('es-AR')}</span></div>
        <div class="row"><span>Pago:</span><span>${entrada.metodo_pago}</span></div>
        <div class="line"></div>
        <div class="row total"><span>TOTAL:</span><span>$${Number(entrada.precio_total).toLocaleString('es-AR')}</span></div>
        <div class="line"></div>
        <div class="center"><small>¡Gracias por acompañar al club!</small></div>
      </body>
    </html>
  `;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1000);
    }
  }, 150);
}

export const useVentaEntradas = ({ club = null } = {}) => {
  const [tipo, setTipoState] = useState(null);
  const [dni, setDniState] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [loading, setLoading] = useState(false);
  const [datosSocio, setDatosSocio] = useState(null);
  const [PRECIOS, setPrecios] = useState(PRECIOS_INICIALES);

  useEffect(() => {
    let activo = true;
    const cargarConfig = async () => {
      try {
        const data = await apiFetch('/ventas/entradas/config', { club });
        if (activo && data?.precios) {
          setPrecios({
            local: Number(data.precios.local ?? PRECIOS_INICIALES.local),
            visitante: Number(data.precios.visitante ?? PRECIOS_INICIALES.visitante),
          });
        }
      } catch {
        // Mantiene precios por defecto
      }
    };
    cargarConfig();
    return () => {
      activo = false;
    };
  }, [club]);

  const setTipo = useCallback((nuevoTipo) => {
    setTipoState(nuevoTipo);
    setDatosSocio(null);
    setDniState('');
    setCantidad(1);
  }, []);

  const setDni = useCallback((valor) => {
    setDniState(valor);
    setDatosSocio(null);
  }, []);

  const verificarSocio = useCallback(async () => {
    const dniLimpio = String(dni || '').trim();
    if (!dniLimpio) {
      return { exito: false, mensaje: 'Ingresá el DNI del socio.' };
    }

    setLoading(true);
    setDatosSocio(null);
    try {
      const data = await apiFetch(`/socios/buscar/${encodeURIComponent(dniLimpio)}`, {
        club,
      });
      let socioEncontrado = Array.isArray(data) ? data[0] : data?.socio || data;

      if (!socioEncontrado?.id) {
        const lista = await apiFetch('/socios', { club });
        const arr = Array.isArray(lista) ? lista : lista?.socios || [];
        socioEncontrado = arr.find((s) => String(s.dni) === dniLimpio);
      }

      if (!socioEncontrado) {
        return { exito: false, mensaje: 'No se encontró un socio registrado con ese DNI.' };
      }

      setDatosSocio(socioEncontrado);
      return { exito: true, socio: socioEncontrado };
    } catch (err) {
      return {
        exito: false,
        mensaje: err?.message || 'Error al verificar el DNI del socio.',
      };
    } finally {
      setLoading(false);
    }
  }, [dni, club]);

  const procesarVenta = useCallback(
    async (metodo = 'efectivo') => {
      if (!tipo) {
        return { exito: false, mensaje: 'Seleccioná el tipo de entrada.' };
      }

      const identificador = String(dni || '').trim();
      if (!identificador) {
        return {
          exito: false,
          mensaje:
            tipo === 'local'
              ? 'Ingresá el DNI del socio.'
              : 'Ingresá el nombre o DNI del visitante.',
        };
      }

      if (tipo === 'local' && !datosSocio) {
        return { exito: false, mensaje: 'Verificá primero el DNI del socio.' };
      }

      const cantidadNum = Math.max(1, parseInt(cantidad, 10) || 1);
      const precioUnitario = Number(PRECIOS[tipo] ?? 0);

      setLoading(true);
      try {
        const resp = await apiFetch('/ventas/entradas', {
          method: 'POST',
          club,
          body: {
            tipo,
            dni: identificador,
            cantidad: cantidadNum,
            precio_unitario: precioUnitario,
            metodo_pago: String(metodo).toUpperCase(),
          },
        });

        const entradaCreada = resp?.entrada || {
          tipo,
          cantidad: cantidadNum,
          precio_unitario: precioUnitario,
          precio_total: cantidadNum * precioUnitario,
          metodo_pago: String(metodo).toUpperCase(),
        };

        imprimirTicketEntrada({
          club,
          entrada: entradaCreada,
          datosSocio,
          identificador,
        });

        setTipoState(null);
        setDniState('');
        setCantidad(1);
        setDatosSocio(null);

        return { exito: true, data: resp };
      } catch (err) {
        return {
          exito: false,
          mensaje: err?.message || 'No se pudo registrar la venta.',
        };
      } finally {
        setLoading(false);
      }
    },
    [tipo, dni, datosSocio, cantidad, PRECIOS, club]
  );

  return {
    tipo,
    setTipo,
    dni,
    setDni,
    cantidad,
    setCantidad,
    loading,
    datosSocio,
    PRECIOS,
    verificarSocio,
    procesarVenta,
  };
};