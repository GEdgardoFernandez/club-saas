import styles from "./navBar.module.css";
import { useNavigate } from 'react-router-dom';
export default function Navbar() {
  const Navigate = useNavigate();
  return (
    <header className={styles.header}>
      
      {/* Logo / Nombre del Dashboard a la izquierda */}
      <div className={styles.brand}>
         Club CO.DE.BA. & U.N.A.V.
      </div>
      <nav className={styles.nav}>
        <span className={styles.navLink} onClick={() => Navigate('/dashboard')}>Inicio</span>
        <span className={styles.navLink} onClick={() => Navigate('/socios')}>Socios</span>
        <span className={styles.navLink} onClick={() => Navigate('/finanzas')}>Finanzas</span>
         <span className={styles.navLink} >Ayuda</span>
      </nav>

    </header>
  );
}