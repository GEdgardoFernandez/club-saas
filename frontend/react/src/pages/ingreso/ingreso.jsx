import { useState, useEffect } from 'react';
import styles from './ingreso.module.css';

export default function Ingreso() {
  const [dni, setDni] = useState('');
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(false);

  // Agrega un número al DNI cuando tocan el pad
  function agregarNumero(num) {
    if (dni.length < 9) {
      setDni(dni + num);
    }
  }

  function borrar() {
    setDni(dni.slice(0, -1));
  }

  function limpiar() {
    setDni('');
    setResultado(null);
  }

  // Consulta al backend si puede entrar
  async function verificar() {
    if (dni.length < 7) return;

    setCargando(true);
    try {
      // 🌟 CORREGIDO: Se agregó '/socios' a la URL correspondiente al Blueprint
      const respuesta = await fetch(`${import.meta.env.VITE_API_URL}/socios/verificar/${dni}`);
      const datos = await respuesta.json();
      
      // datos trae: { habilitado: true/false, mensaje: "...", socio: {...} } o un { error: "..." }
      setResultado(datos);
    } catch (err) {
      setResultado({ habilitado: false, mensaje: 'Error de conexión con el servidor' });
    }
    setCargando(false);
  }

  // 🌟 MEJORA: Manejo limpio del temporizador para reiniciar la pantalla
  useEffect(() => {
    if (!resultado) return;

    const timer = setTimeout(() => {
      limpiar();
    }, 4000);

    return () => clearTimeout(timer); // Limpieza si el componente se desmonta
  }, [resultado]);

  // Determina el color según el resultado
  function getClaseResultado() {
    if (!resultado) return '';
    // 🌟 CORREGIDO: Se lee 'habilitado' en lugar de 'acceso'
    if (resultado.error || !resultado.habilitado) return styles.denegado;
    return styles.permitido;
  }

  return (
    <div className={styles.pantalla}>
      <h1 className={styles.titulo}> Club CO.DE.BA. & U.N.A.V. — Ingreso</h1>

      {!resultado ? (
        <div className={styles.contenedorPad}>
          <div className={styles.display}>
            {dni || 'Ingresá tu DNI'}
          </div>

          <div className={styles.pad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
              <button key={num} className={styles.tecla} onClick={() => agregarNumero(num)}>
                {num}
              </button>
            ))}
            <button className={styles.teclaBorrar} onClick={borrar}>⌫</button>
            <button className={styles.tecla} onClick={() => agregarNumero(0)}>0</button>
            <button
              className={styles.teclaVerificar}
              onClick={verificar}
              disabled={cargando || dni.length < 7}
            >
              {cargando ? '...' : 'OK'}
            </button>
          </div>
        </div>
      ) : (
        <div className={`${styles.resultado} ${getClaseResultado()}`}>
          <div className={styles.icono}>
            {/* 🌟 CORREGIDO: Condición basada en 'habilitado' */}
            {resultado.habilitado ? '✓' : '✕'}
          </div>
          <div className={styles.mensajeGrande}>
            {/* 🌟 CORREGIDO: Extraemos el nombre desde el objeto 'socio' que envía el back */}
            {resultado.socio ? resultado.socio.nombre_apellido : 'Atención'}
          </div>
          <div className={styles.mensajeChico}>
            {resultado.mensaje || resultado.error}
          </div>
        </div>
      )}
    </div>
  );
}