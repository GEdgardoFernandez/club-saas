import { useState } from 'react';

export const useVentaEntradas = () => {
  const [tipo, setTipo] = useState(null); // 'local' o 'visitante'
  const [dni, setDni] = useState(''); // DNI o Nombre
  const [cantidad, setCantidad] = useState(1);
  const [loading, setLoading] = useState(false);
  const [datosSocio, setDatosSocio] = useState(null);

  const PRECIOS = { local: 1000, visitante: 2000 };
  const api = "gentle-happiness-production-36b6.up.railway.app";
  const locaApi = "http://localhost:3000";
  const verificarSocio = async () => {
    setLoading(true);
    try {
      // Simulación de llamado a tu API
      const res = await fetch( `${api}/socios/buscar/${dni}` );
      const data = await res.json();
      if (data.valido) setDatosSocio(data);
      else alert("Socio no encontrado o inactivo");
    } catch (err) { alert("Error de red"); }
    finally { setLoading(false); }
  };

  const procesarVenta = async (metodo) => {
    const total = cantidad * PRECIOS[tipo];
    const payload = { tipo, dni, cantidad, total, metodo };

    try {
      setLoading(true);
      await fetch(`${api}/ventas`, { method: 'POST', body: JSON.stringify(payload) });
      
      // Lógica de impresión (vía window.print o driver de impresora)
      imprimirTicket(payload);
      alert("Venta registrada con éxito");
    } catch (e) {
      alert("Error al procesar pago");
    } finally { setLoading(false); }
  };

  const imprimirTicket = (data) => {
    // Aquí invocas la lógica de impresión de tu sistema buffet
    console.log("Imprimiendo ticket...", data);
  };

  return { tipo, setTipo, dni, setDni, cantidad, setCantidad, 
           loading, datosSocio, PRECIOS, verificarSocio, procesarVenta };
};