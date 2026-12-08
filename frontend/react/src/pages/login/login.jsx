import { useState, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthStore } from '../../store/useAuthStore';
import styles from './login.module.css';

function obtenerClubGuardado() {
  try {
    const raw =
      localStorage.getItem('club_activo') || localStorage.getItem('club');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function normalizarClavePlan(planRaw) {
  if (!planRaw) return null;
  const clave = String(planRaw)
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function detectarRolPostLogin() {
  const estadoStore = useAuthStore.getState?.() || {};
  const rolStore = String(
    estadoStore.usuario?.rol || estadoStore.usuario?.role || ''
  ).toUpperCase();
  if (rolStore) return rolStore;

  const rolLocal = String(localStorage.getItem('role') || '').toUpperCase();
  if (rolLocal) return rolLocal;

  try {
    const token = localStorage.getItem('token');
    if (!token) return '';
    const payload = JSON.parse(
      window.atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))
    );
    return String(payload?.role || payload?.rol || '').toUpperCase();
  } catch {
    return '';
  }
}

const ETIQUETAS_PLAN = {
  BASICO: 'Plan Básico',
  INTERMEDIO: 'Plan Intermedio',
  AVANZADO: 'Plan Avanzado',
};

export default function Login({
  club: clubProp = null,
  plan: planProp = null,
  onAbrirAyuda,
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [cargando, setCargando] = useState(false);

  const [searchParams] = useSearchParams();
  const { login, error } = useAuthStore();
  const navigate = useNavigate();

  const club = useMemo(() => {
    const guardado = obtenerClubGuardado();
    const slugQuery = searchParams.get('club');
    const base =
      clubProp && typeof clubProp === 'object' ? clubProp : guardado;

    if (slugQuery && !base?.slug) {
      return {
        ...base,
        slug: slugQuery,
        nombre: base?.nombre || slugQuery.toUpperCase(),
      };
    }
    return base || {};
  }, [clubProp, searchParams]);

  const clavePlan = useMemo(
    () =>
      normalizarClavePlan(
        planProp || club?.plan || club?.plan_nombre || club?.tipo_plan
      ),
    [planProp, club]
  );

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#1e293b';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const logoClub = club.logoUrl || club.logo_url || '';
  const fondoClub = club.fondoUrl || club.fondo_url || '';
  const nombreClub = club.nombre || 'Gestión Deportiva';

  const estiloPagina = {
    '--login-primary': colorPrimario,
    '--login-secondary': colorSecundario,
    '--login-accent': colorAcento,
    ...(fondoClub ? { backgroundImage: `url(${fondoClub})` } : {}),
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) return;

    setCargando(true);
    const exito = await login(email.trim(), password, club?.slug || null);
    setCargando(false);

    if (exito) {
      const rol = detectarRolPostLogin();
      navigate(rol === 'SUPERADMIN' ? '/admin/clubes' : '/dashboard', {
        replace: true,
      });
    }
  };

  return (
    <div className={styles.pageContainer} style={estiloPagina}>
      <header className={styles.header}>
        <div className={styles.logoArea}>
          {logoClub ? (
            <div className={styles.circleLogo}>
              <img src={logoClub} alt={`Logo ${nombreClub}`} />
            </div>
          ) : (
            <div className={styles.circleLogoFallback} aria-hidden="true">
              {nombreClub.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div className={styles.titleBlock}>
            <h1 className={styles.title}>{nombreClub}</h1>
            {clavePlan && (
              <span className={styles.planBadge}>
                {ETIQUETAS_PLAN[clavePlan]}
              </span>
            )}
          </div>
        </div>

        <nav className={styles.nav} aria-label="Accesos rápidos">
          <button
            type="button"
            className={styles.navLink}
            onClick={() => navigate('/')}
          >
            Inicio
          </button>
          <button
            type="button"
            className={styles.navLink}
            onClick={() => navigate('/ingreso')}
          >
            Ingreso Rápido
          </button>
          {typeof onAbrirAyuda === 'function' && (
            <button
              type="button"
              className={styles.navLink}
              onClick={onAbrirAyuda}
            >
              Ayuda
            </button>
          )}
        </nav>
      </header>

      <main className={styles.mainContent}>
        <form onSubmit={handleSubmit} className={styles.form}>
          <div className={styles.formHeader}>
            <h2 className={styles.formTitle}>Iniciar Sesión</h2>
            <p className={styles.formSubtitle}>
              Ingresá tus credenciales para acceder al panel de {nombreClub}
            </p>
          </div>

          {error && (
            <div className={styles.errorMsg} role="alert">
              {error}
            </div>
          )}

          <div className={styles.fieldGroup}>
            <label htmlFor="login-usuario" className={styles.label}>
              Usuario o correo
            </label>
            <input
              id="login-usuario"
              type="text"
              placeholder="Nombre de usuario"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={styles.input}
              required
              autoComplete="username"
              disabled={cargando}
            />
          </div>

          <div className={styles.fieldGroup}>
            <label htmlFor="login-password" className={styles.label}>
              Contraseña
            </label>
            <div className={styles.passwordWrapper}>
              <input
                id="login-password"
                type={mostrarPassword ? 'text' : 'password'}
                placeholder="Contraseña"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={styles.input}
                required
                autoComplete="current-password"
                disabled={cargando}
              />
              <button
                type="button"
                className={styles.togglePass}
                onClick={() => setMostrarPassword((prev) => !prev)}
                tabIndex={-1}
              >
                {mostrarPassword ? 'Ocultar' : 'Ver'}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className={styles.btnIngresar}
            disabled={cargando}
          >
            {cargando ? 'Ingresando...' : 'Ingresar'}
          </button>
        </form>
      </main>
    </div>
  );
}