import styles from './buscador.module.css';

export default function Buscador({ busqueda, setBusqueda }) {
  return (
    <div className={styles.searchWrapper}>
      <input
        type="text"
        className={styles.searchInput}
        placeholder="Buscar Socio"
        value={busqueda}
        onChange={(e) => setBusqueda(e.target.value)}
      />
      
      {/* Ícono de Lupa estilizado */}
      <div className={styles.searchIcon}>
        <svg 
          xmlns="http://www.w3.org/2000/svg" 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeLinecap="round" 
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8"></circle>
          <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
        </svg>
      </div>
    </div>
  );
}