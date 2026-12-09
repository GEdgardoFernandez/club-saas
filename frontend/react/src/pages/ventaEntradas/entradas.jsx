import React, { useMemo, useState } from 'react';
import { useVentaEntradas } from '../../hooks/useVentaEntradas';
import styles from './entradas.module.css';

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

function resolverPermisosEntradas(club = {}, planProp = null) {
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

  let permitido = codigo === 'INTERMEDIO' || codigo === 'AVANZADO';
  let permiteTransferencia = codigo === 'AVANZADO';

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    if (set.has('entradas') || set.has('venta_entradas')) {
      permitido = true;
    }
    if (set.has('transferencia') || set.has('pagos_digitales')) {
      permiteTransferencia = true;
    }
  } else if (custom && typeof custom === 'object') {
    if (custom.entradas !== undefined || custom.ventaEntradas !== undefined) {
      permitido = Boolean(custom.entradas ?? custom.ventaEntradas);
    }
    if (custom.transferencia !== undefined) {
      permiteTransferencia = Boolean(custom.transferencia);
    }
  }

  return {
    codigo,
    etiqueta: etiquetas[codigo] || 'Plan Avanzado',
    permitido,
    permiteTransferencia,
  };
}

const Entradas = ({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) => {
  const club = useMemo(() => {
    if (clubProp && typeof clubProp === 'object') return clubProp;
    return obtenerClubGuardado();
  }, [clubProp]);

  const permiso = useMemo(
    () => resolverPermisosEntradas(club, planProp),
    [club, planProp]
  );

  const {
    tipo,
    setTipo,
    dni,
    setDni,
    cantidad,
    setCantidad,
    loading,
    datosSocio,
    PRECIOS,
    verificarSocio,
    procesarVenta,
  } = useVentaEntradas({ club, plan: permiso.codigo });

  const [mensajeEstado, setMensajeEstado] = useState(null);

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#16a34a';
  const logoClub = club.logoUrl || club.logo_url || '';
  const nombreClub = club.nombre || 'Institución';

  const estiloTema = {
    '--ent-primary': colorPrimario,
    '--ent-secondary': colorSecundario,
    '--ent-accent': colorAcento,
  };

  const resetearFlujo = () => {
    setTipo(null);
    setMensajeEstado(null);
  };

  const handleVerificar = async () => {
    setMensajeEstado(null);
    const res = await verificarSocio();
    if (res && !res.exito && res.mensaje) {
      setMensajeEstado({ tipo: 'error', texto: res.mensaje });
    }
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'Enter' && tipo === 'local' && !datosSocio && dni.trim()) {
      e.preventDefault();
      handleVerificar();
    }
  };

  const handlePagar = async (metodo) => {
    setMensajeEstado(null);
    const res = await procesarVenta(metodo);
    if (!res) return;
    if (res.exito) {
      setMensajeEstado({
        tipo: 'ok',
        texto: 'Venta registrada y ticket enviado a impresión.',
      });
    } else if (res.mensaje) {
      setMensajeEstado({ tipo: 'error', texto: res.mensaje });
    }
  };

  const cantidadNumerica = Math.max(1, Number(cantidad) || 1);
  const precioUnitario = tipo ? Number(PRECIOS?.[tipo] ?? 0) : 0;
  const totalPagar = cantidadNumerica * precioUnitario;

  return (
    <div className={styles.page} style={estiloTema}>
      <div className={styles.container}>
        <div className={styles.topAccent} />

        <div className={styles.header}>
          <div className={styles.clubMeta}>
            {logoClub ? (
              <img src={logoClub} alt="" className={styles.clubLogo} />
            ) : null}
            <span className={styles.clubBadge}>{nombreClub}</span>
            <span className={styles.planBadge}>{permiso.etiqueta}</span>
          </div>
          <h2 className={styles.titulo}>Boletería y Entradas</h2>
        </div>

        <div className={styles.card}>
          {mensajeEstado && !tipo && (
            <div
              role="status"
              style={{ marginBottom: '1rem' }}
              className={`${styles.feedback} ${
                mensajeEstado.tipo === 'ok'
                  ? styles.feedbackOk
                  : styles.feedbackError
              }`}
            >
              {mensajeEstado.texto}
            </div>
          )}

          {!permiso.permitido ? (
            <div className={styles.avisoPlan} role="status">
              <p className={styles.avisoTexto}>
                La venta de entradas requiere <strong>Plan Intermedio</strong> o
                superior (actual: {permiso.etiqueta}).
              </p>
              {typeof onSolicitarUpgrade === 'function' && (
                <button
                  type="button"
                  className={styles.btnUpgrade}
                  onClick={() => onSolicitarUpgrade(permiso.codigo, 'entradas')}
                >
                  Mejorar plan
                </button>
              )}
            </div>
          ) : !tipo ? (
            <div className={styles.selectorTipo}>
              <h3 className={styles.subtitulo}>Seleccioná tipo de entrada</h3>
              <div className={styles.tipoGrid}>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnLocal}`}
                  onClick={() => {
                    setMensajeEstado(null);
                    setTipo('local');
                  }}
                >
                  <span>Local (Socio)</span>
                  <small>${Number(PRECIOS?.local ?? 0).toLocaleString('es-AR')}</small>
                </button>
                <button
                  type="button"
                  className={`${styles.btn} ${styles.btnVisitante}`}
                  onClick={() => {
                    setMensajeEstado(null);
                    setTipo('visitante');
                  }}
                >
                  <span>Visitante</span>
                  <small>
                    ${Number(PRECIOS?.visitante ?? 0).toLocaleString('es-AR')}
                  </small>
                </button>
              </div>
            </div>
          ) : (
            <div className={styles.flujoVenta}>
              <div className={styles.flujoTop}>
                <h3 className={styles.subtitulo}>
                  Venta de Entradas · {tipo === 'local' ? 'LOCAL (SOCIO)' : 'VISITANTE'}
                </h3>
                <span className={styles.precioUnit}>
                  ${precioUnitario.toLocaleString('es-AR')} c/u
                </span>
              </div>

              {mensajeEstado && (
                <div
                  role="status"
                  className={`${styles.feedback} ${
                    mensajeEstado.tipo === 'ok'
                      ? styles.feedbackOk
                      : styles.feedbackError
                  }`}
                >
                  {mensajeEstado.texto}
                </div>
              )}

              <label htmlFor="entrada-identificador" className={styles.label}>
                {tipo === 'local' ? 'DNI del Socio' : 'Nombre o DNI del Visitante'}
              </label>
              <input
                id="entrada-identificador"
                type="text"
                className={styles.input}
                placeholder={
                  tipo === 'local' ? 'Ingresá el DNI del socio' : 'Nombre o DNI del visitante'
                }
                value={dni}
                onChange={(e) => setDni(e.target.value)}
                onKeyDown={handleInputKeyDown}
                disabled={loading}
              />

              {tipo === 'local' && !datosSocio && (
                <button
                  type="button"
                  className={styles.btnSecundario}
                  onClick={handleVerificar}
                  disabled={loading || !dni.trim()}
                >
                  {loading ? 'Verificando...' : 'Verificar Socio'}
                </button>
              )}

              {tipo === 'local' && datosSocio && (
                <div className={styles.socioBox}>
                  <p className={styles.texto}>
                    <strong>Nombre:</strong> {datosSocio.nombre_apellido}
                  </p>
                  <p className={styles.texto}>
                    <strong>DNI:</strong> {datosSocio.dni}
                  </p>
                  <p className={styles.texto}>
                    <strong>N° Socio:</strong> {datosSocio.numero_socio || '—'}
                  </p>
                </div>
              )}

              {(tipo === 'visitante' || datosSocio) && (
                <>
                  <label htmlFor="entrada-cantidad" className={styles.label}>
                    Cantidad de entradas
                  </label>
                  <input
                    id="entrada-cantidad"
                    type="number"
                    min="1"
                    className={styles.input}
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                    disabled={loading}
                  />

                  <p className={styles.total}>
                    Total a pagar: ${totalPagar.toLocaleString('es-AR')}
                  </p>

                  <div className={styles.accionesPago}>
                    <button
                      type="button"
                      className={`${styles.btn} ${styles.btnConfirmar}`}
                      onClick={() => handlePagar('efectivo')}
                      disabled={loading || !dni.trim()}
                    >
                      {loading ? 'Procesando...' : 'Imprimir Ticket (Efectivo)'}
                    </button>

                    {permiso.permiteTransferencia && (
                      <button
                        type="button"
                        className={`${styles.btn} ${styles.btnTransferencia}`}
                        onClick={() => handlePagar('transferencia')}
                        disabled={loading || !dni.trim()}
                      >
                        {loading ? 'Procesando...' : 'Transferencia'}
                      </button>
                    )}
                  </div>
                </>
              )}

              <button
                type="button"
                className={styles.btnCancelar}
                onClick={resetearFlujo}
                disabled={loading}
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Entradas;