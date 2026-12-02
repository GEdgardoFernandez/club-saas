import React from 'react';
import { useVentaEntradas } from '../../hooks/useVentaEntradas';
import styles from './entradas.module.css';

const Entradas = () => {
  const { tipo, setTipo, dni, setDni, cantidad, setCantidad, 
          loading, datosSocio, PRECIOS, verificarSocio, procesarVenta } = useVentaEntradas();

  if (!tipo) return (
    <div className={styles.container}>
      <h2>Seleccione tipo de entrada</h2>
      <button className={styles.btn} onClick={() => setTipo('local')}>Local (Socio)</button>
      <button className={styles.btn} onClick={() => setTipo('visitante')}>Visitante</button>
    </div>
  );

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <h3>Venta de Entradas: {tipo.toUpperCase()}</h3>
        
        <input 
          className={styles.input} 
          placeholder={tipo === 'local' ? "DNI del Socio" : "Nombre del Visitante"}
          value={dni} 
          onChange={(e) => setDni(e.target.value)} 
        />

        {tipo === 'local' && !datosSocio && (
          <button onClick={verificarSocio} disabled={loading}>Verificar Socio</button>
        )}
        {
          (tipo === 'local' && datosSocio) && (
            <div>
              <p className={styles.texto}>Nombre: {datosSocio.nombre_apellido}</p>
              <p className={styles.texto}>DNI: {datosSocio.dni}</p>
              <p className={styles.texto}>N° Socio: {datosSocio.numero_socio}</p>
            </div>
          )
        }
        {(tipo === 'visitante' || datosSocio) && (
          <>
            <input type="number" className={styles.input} value={cantidad} onChange={(e) => setCantidad(e.target.value)} />
            <p className={styles.total}>Total a pagar: ${cantidad * PRECIOS[tipo]}</p>
            
            <button className={styles.btn} onClick={() => procesarVenta('efectivo')}>IMPRIMIR TICKET (EFECTIVO)</button>
          </>
        )}
        
        <button onClick={() => window.location.reload()}>Cancelar</button>
      </div>
    </div>
  );
};

export default Entradas;