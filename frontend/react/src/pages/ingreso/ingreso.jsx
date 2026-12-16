import { useState, useEffect, useMemo, useCallback } from 'react';
import { obtenerPermisosPlan } from '../../config/planes';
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

export default function Ingreso({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const [codigo, setCodigo] = useState('');
  const [resultado, setResultado] = useState(null);
  const [cargando, setCargando] = useState(false);

  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object' && Object.keys(clubProp).length > 0) {
      return clubProp;
    }
    return obtenerClubGuardado();
  }, [clubProp]);

  const permiso = useMemo(
    () => obtenerPermisosPlan(club, planProp),
    [club, planProp]
  );

  const agregarCaracter = useCallback(
    (char) => {
      if (cargando || resultado) return;
      setCodigo((prev) => (prev.length < 40 ? `${prev}${char}` : prev));
    },
    [cargando, resultado]
  );

  const borrar = useCallback(() => {
    if (cargando || resultado) return;
    setCodigo((prev) => prev.slice(0, -1));
  }, [cargando, resultado]);

  const limpiar = useCallback(() => {
    setCodigo('');
    setResultado(null);
  }, []);

  const verificar = useCallback(
    async (valorDirecto = null) => {
      const identificador = String(valorDirecto ?? codigo).trim();
      if (identificador.length < 3 || cargando) return;

      const esSoloNumeros = /^[0-9]+$/.test(identificador);
      if (esSoloNumeros && identificador.length < 6) return;

      setCargando(true);
      try {
        const apiUrl =
          club?.apiUrl ||
          club?.api_url ||
          import.meta.env.VITE_API_URL ||
          'http://localhost:5000';
        const token = localStorage.getItem('token') || '';

        const respuesta = await fetch(`${apiUrl}/ingresos/verificar`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            identificador,
            metodo_acceso: esSoloNumeros ? 'dni' : 'qr',
          }),
        });

        const datos = await respuesta.json().catch(() => ({}));
        setResultado(datos);
      } catch {
        setResultado({
          habilitado: false,
          status: 'DENEGADO',
          mensaje: 'Error de conexión con el servidor',
        });
      } finally {
        setCargando(false);
      }
    },
    [codigo, cargando, club?.apiUrl, club?.api_url]
  );

  useEffect(() => {
    if (!resultado) return;
    const timer = setTimeout(() => {
      limpiar();
    }, 4000);
    return () => clearTimeout(timer);
  }, [resultado, limpiar]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;

      if (resultado) {
        if (e.key === 'Escape' || e.key === 'Enter') {
          e.preventDefault();
          limpiar();
        }
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        borrar();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        verificar();
      } else if (e.key === 'Escape') {
        limpiar();
      } else if (e.key.length === 1 && /^[a-zA-Z0-9:_-]$/.test(e.key)) {
        // Soporta tanto teclado numérico (DNI) como lectores USB de códigos QR
        e.preventDefault();
        agregarCaracter(e.key);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [resultado, agregarCaracter, borrar, verificar, limpiar]);

  function getClaseResultado() {
    if (!resultado) return '';
    if (resultado.error || !resultado.habilitado) return styles.denegado;
    if (resultado.advertencia || resultado.status === 'ADVERTENCIA') {
      return styles.advertencia;
    }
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

      {!resultado ? (
        <div className={styles.contenedorPad}>
          <div className={styles.display} aria-live="polite">
            {codigo || 'DNI o escaneá QR'}
          </div>

          <div className={styles.pad}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                type="button"
                className={styles.tecla}
                onClick={() => agregarCaracter(String(num))}
                disabled={cargando}
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              className={styles.teclaBorrar}
              onClick={borrar}
              disabled={cargando || codigo.length === 0}
              aria-label="Borrar último dígito"
            >
              ⌫
            </button>
            <button
              type="button"
              className={styles.tecla}
              onClick={() => agregarCaracter('0')}
              disabled={cargando}
            >
              0
            </button>
            <button
              type="button"
              className={styles.teclaVerificar}
              onClick={() => verificar()}
              disabled={cargando || codigo.length < 3}
            >
              {cargando ? '...' : 'OK'}
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`${styles.resultado} ${getClaseResultado()}`}
          role="status"
          onClick={limpiar}
        >
          <div className={styles.icono} aria-hidden="true">
            {resultado.habilitado ? '✓' : '✕'}
          </div>
          <div className={styles.mensajeGrande}>
            {resultado.socio ? resultado.socio.nombre_apellido : 'Acceso Denegado'}
          </div>
          <div className={styles.mensajeChico}>
            {resultado.mensaje || resultado.error}
          </div>
          {resultado.socio?.categoria && (
            <div style={{ marginTop: '8px', fontSize: '0.9rem', opacity: 0.9 }}>
              {resultado.socio.disciplina} · {resultado.socio.categoria}
            </div>
          )}
        </div>
      )}
    </div>
  );
}