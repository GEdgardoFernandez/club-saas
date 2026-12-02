import { useState, useEffect, useMemo, useCallback } from 'react';
import styles from './ingreso.module.css';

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
  const clave = String(planRaw || 'AVANZADO')
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (['BASIC', 'BASICO', 'INICIAL', 'STARTER'].includes(clave)) return 'BASICO';
  if (['INTERMEDIO', 'MEDIO', 'PRO', 'PLUS'].includes(clave)) return 'INTERMEDIO';
  return 'AVANZADO';
}

function resolverPermisoIngreso(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );

  const etiquetas = {
    BASICO: 'Plan Básico',
    INTERMEDIO: 'Plan Intermedio',
    AVANZADO: 'Plan Avanzado',
  };

  const custom =
    club.funciones_plan ||
    club.funcionesPlan ||
    club.features ||
    club.permisos_plan ||
    null;

  let permitido = true;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    if (set.size > 0 && !set.has('control_acceso') && !set.has('ingreso')) {
      permitido = false;
    }
  } else if (custom && typeof custom === 'object') {
    if (custom.controlAcceso !== undefined || custom.control_acceso !== undefined) {
      permitido = Boolean(custom.controlAcceso ?? custom.control_acceso);
    }
  }

  return {
    codigo,
    etiqueta: etiquetas[codigo] || 'Plan Avanzado',
    permitido,
  };
}

export default function Ingreso({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const [dni, setDni] = useState('');
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(false);

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const permiso = useMemo(
    () => resolverPermisoIngreso(club, planProp),
    [club, planProp]
  );

  const agregarNumero = useCallback(
    (num) => {
      if (!permiso.permitido || cargando || resultado) return;
      setDni((prev) => (prev.length < 9 ? `${prev}${num}` : prev));
    },
    [permiso.permitido, cargando, resultado]
  );

  const borrar = useCallback(() => {
    if (!permiso.permitido || cargando || resultado) return;
    setDni((prev) => prev.slice(0, -1));
  }, [permiso.permitido, cargando, resultado]);

  const limpiar = useCallback(() => {
    setDni('');
    setResultado(null);
  }, []);

  const verificar = useCallback(async () => {
    if (!permiso.permitido || dni.length < 7 || cargando) return;

    setCargando(true);
    try {
      const apiUrl =
        club?.apiUrl ||
        club?.api_url ||
        import.meta.env.VITE_API_URL ||
        'http://localhost:5000';
      const query = club?.slug
        ? `?club=${encodeURIComponent(club.slug)}`
        : '';

      const respuesta = await fetch(
        `${apiUrl}/socios/verificar/${encodeURIComponent(dni)}${query}`
      );
      const datos = await respuesta.json().catch(() => ({}));
      setResultado(datos);
    } catch {
      setResultado({
        habilitado: false,
        mensaje: 'Error de conexión con el servidor',
      });
    } finally {
      setCargando(false);
    }
  }, [permiso.permitido, dni, cargando, club?.apiUrl, club?.api_url, club?.slug]);

  useEffect(() => {
    if (!resultado) return;
    const timer = setTimeout(() => {
      limpiar();
    }, 4000);
    return () => clearTimeout(timer);
  }, [resultado, limpiar]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!permiso.permitido) return;
      if (resultado) {
        if (e.key === 'Escape') limpiar();
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        agregarNumero(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        borrar();
      } else if (e.key === 'Enter' && dni.length >= 7) {
        e.preventDefault();
        verificar();
      } else if (e.key === 'Escape') {
        limpiar();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [permiso.permitido, resultado, dni.length, agregarNumero, borrar, verificar, limpiar]);

  function getClaseResultado() {
    if (!resultado) return '';
    if (resultado.error || !resultado.habilitado) return styles.denegado;
    return styles.permitido;
  }

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#1e293b';
  const colorAcento = club.colorAcento || club.color_acento || '#0284c7';
  const logoClub = club.logoUrl || club.logo_url || '';
  const fondoClub = club.fondoUrl || club.fondo_url || '';
  const nombreClub = club.nombre || 'Control de Ingreso';

  const estiloPantalla = {
    '--ing-primary': colorPrimario,
    '--ing-secondary': colorSecundario,
    '--ing-accent': colorAcento,
    ...(fondoClub ? { backgroundImage: `url(${fondoClub})` } : {}),
  };

  return (
    <div className={styles.pantalla} style={estiloPantalla}>
      <div className={styles.topBar}>
        <div className={styles.clubIdentidad}>
          {logoClub ? (
            <img src={logoClub} alt="" className={styles.clubLogo} />
          ) : null}
          <h1 className={styles.titulo}>{nombreClub} — Ingreso</h1>
        </div>
        <span className={styles.planBadge}>{permiso.etiqueta}</span>
      </div>

      {!permiso.permitido ? (
        <div className={styles.avisoPlan} role="status">
          <p className={styles.avisoTexto}>
            El puesto de ingreso requiere habilitar esta función en el{' '}
            <strong>{permiso.etiqueta}</strong>.
          </p>
          {typeof onSolicitarUpgrade === 'function' && (
            <button
              type="button"
              className={styles.btnUpgrade}
              onClick={() => onSolicitarUpgrade(permiso.codigo, 'ingreso')}
            >
              Mejorar plan
            </button>
          )}
        </div>
      ) : !resultado ? (
        <div className={styles.contenedorPad}>
          <div className={styles.display} aria-live="polite">
            {dni || 'Ingresá tu DNI'}
          </div>

          <div className={styles.pad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                type="button"
                className={styles.tecla}
                onClick={() => agregarNumero(num)}
                disabled={cargando}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className={styles.teclaBorrar}
              onClick={borrar}
              disabled={cargando || dni.length === 0}
              aria-label="Borrar último dígito"
            >
              ⌫
            </button>
            <button
              type="button"
              className={styles.tecla}
              onClick={() => agregarNumero(0)}
              disabled={cargando}
            >
              0
            </button>
            <button
              type="button"
              className={styles.teclaVerificar}
              onClick={verificar}
              disabled={cargando || dni.length < 7}
            >
              {cargando ? '...' : 'OK'}
            </button>
          </div>
        </div>
      ) : (
        <div className={`${styles.resultado} ${getClaseResultado()}`} role="status">
          <div className={styles.icono} aria-hidden="true">
            {resultado.habilitado ? '✓' : '✕'}
          </div>
          <div className={styles.mensajeGrande}>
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