import { useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import styles from './navBar.module.css';

const PERMISOS_NAV_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    finanzas: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    finanzas: true,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    finanzas: true,
  },
};

function normalizarClavePlan(planRaw) {
  const clave = String(planRaw || 'AVANZADO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function esSuperAdmin() {
  if (typeof window === 'undefined') return false;
  const rol = String(window.localStorage.getItem('role') || '').toUpperCase();
  if (rol === 'SUPERADMIN') return true;
  try {
    const token = window.localStorage.getItem('token');
    if (!token) return false;
    const payload = JSON.parse(window.atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return String(payload?.role || payload?.rol || '').toUpperCase() === 'SUPERADMIN';
  } catch {
    return false;
  }
}

function resolverFuncionesNav(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club?.plan || club?.plan_nombre || club?.tipo_plan || 'AVANZADO'
  );
  const base = PERMISOS_NAV_POR_PLAN[codigo] || PERMISOS_NAV_POR_PLAN.AVANZADO;

  const custom =
    club?.funciones_plan ||
    club?.funcionesPlan ||
    club?.features ||
    club?.permisos_plan ||
    null;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    return {
      codigo,
      etiqueta: base.etiqueta,
      finanzas:
        set.has('finanzas') ||
        set.has('cobros') ||
        set.has('reportes_financieros') ||
        base.finanzas,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      finanzas:
        custom.finanzas ??
        custom.cobros ??
        custom.reportesFinancieros ??
        base.finanzas,
    };
  }

  return {
    codigo,
    ...base,
  };
}

export default function Navbar({
  club = {},
  plan = null,
  onAbrirAyuda,
  onSolicitarUpgrade,
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const superAdmin = useMemo(() => esSuperAdmin(), []);
  const funciones = useMemo(() => resolverFuncionesNav(club, plan), [club, plan]);

  const colorPrimario = club?.colorPrimario || club?.color_primario || '#0f172a';
  const colorSecundario = club?.colorSecundario || club?.color_secundario || '#334155';
  const colorAcento = club?.colorAcento || club?.color_acento || '#0284c7';
  const logoClub = club?.logoUrl || club?.logo_url || '';
  const nombreClub = club?.nombre || (superAdmin ? 'SuperAdmin SaaS' : 'Panel de Gestión');

  const estiloTema = {
    '--nav-primary': colorPrimario,
    '--nav-secondary': colorSecundario,
    '--nav-accent': colorAcento,
  };

  const handleFinanzasClick = () => {
    if (funciones.finanzas) {
      navigate('/finanzas');
      return;
    }
    if (typeof onSolicitarUpgrade === 'function') {
      onSolicitarUpgrade(funciones.codigo, 'finanzas');
    }
  };

  const handleAyudaClick = () => {
    if (typeof onAbrirAyuda === 'function') {
      onAbrirAyuda();
    } else {
      navigate('/ayuda');
    }
  };

  return (
    <header className={styles.header} style={estiloTema}>
      <div className={styles.brandGroup}>
        {logoClub ? (
          <img src={logoClub} alt="" className={styles.brandLogo} />
        ) : null}
        <button
          type="button"
          className={styles.brand}
          onClick={() => navigate(superAdmin ? '/admin/clubes' : '/dashboard')}
        >
          {nombreClub}
        </button>
        <span className={styles.planBadge}>
          {superAdmin ? 'SUPERADMIN' : funciones.etiqueta}
        </span>
      </div>

      <nav className={styles.nav} aria-label="Navegación principal">
        {superAdmin ? (
          <button
            type="button"
            className={`${styles.navLink} ${
              pathname.startsWith('/admin/clubes') ? styles.active : ''
            }`}
            onClick={() => navigate('/admin/clubes')}
          >
            Clubes y Planes
          </button>
        ) : (
          <>
            <button
              type="button"
              className={`${styles.navLink} ${
                pathname === '/dashboard' ? styles.active : ''
              }`}
              onClick={() => navigate('/dashboard')}
            >
              Inicio
            </button>

            <button
              type="button"
              className={`${styles.navLink} ${
                pathname.startsWith('/socios') ? styles.active : ''
              }`}
              onClick={() => navigate('/socios')}
            >
              Socios
            </button>

            <button
              type="button"
              className={`${styles.navLink} ${
                pathname.startsWith('/finanzas') ? styles.active : ''
              } ${!funciones.finanzas ? styles.locked : ''}`}
              onClick={handleFinanzasClick}
              title={
                funciones.finanzas
                  ? 'Ir a Finanzas'
                  : `Disponible desde Plan Intermedio (actual: ${funciones.etiqueta})`
              }
            >
              Finanzas
              {!funciones.finanzas ? (
                <span className={styles.lockTag}>Plan</span>
              ) : null}
            </button>
          </>
        )}

        <button
          type="button"
          className={`${styles.navLink} ${
            pathname.startsWith('/ayuda') ? styles.active : ''
          }`}
          onClick={handleAyudaClick}
        >
          Ayuda
        </button>
      </nav>
    </header>
  );
}