import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import styles from '../login/login.module.css';
import codeba from '../../assets/codeba.png';
import logoCodeba from '../../assets/logoCodeba.ico';
export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  
  const { login, error } = useAuthStore();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    setCargando(true);
    const exito = await login(email, password);
    setCargando(false);

    if (exito) {
      // Si las credenciales son válidas, pasamos directo al Dashboard blindado
      navigate('/dashboard');
    }
  };

  return (
    <div className={styles.pageContainer}>
      
      {/* ─── BARRA SUPERIOR (HEADER) ─── */}
      <header className={styles.header}>
        <div className={styles.logoArea}>
          <div className={styles.circleLogo}><img src={logoCodeba} alt="" /></div>
          <h1 className={styles.title}>Gestion  Club CO.DE.BA. & U.N.A.V.</h1>
        </div>
        <nav className={styles.nav}>
          <span className={styles.navLink}>Home</span>
          <span className={styles.navLink}>About</span>
          <span className={styles.navLink}>Contact</span>
        </nav>
      </header>

      {/* ─── FORMULARIO DE ACCESO ─── */}
      <main className={styles.mainContent}>
        <form onSubmit={handleSubmit} className={styles.form}>
          
          {/* Alerta si el backend devuelve algún error de credenciales */}
          {error && <div className={styles.errorMsg}>⚠️ {error}</div>}

          <input
            type="text"
            placeholder="Nombre de Usuario"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={styles.input}
            required
            autoComplete="username"
          />

          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={styles.input}
            required
            autoComplete="current-password"
          />

          <button 
            type="submit" 
            className={styles.btnIngresar}
            disabled={cargando}
          >
            {cargando ? 'Entrando...' : 'Ingresar'}
          </button>

        </form>
      </main>

    </div>
  );
}