import { useMemo, useState } from "react";
import styles from "./panelFinanzas.module.css";

const NOMBRES_MES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

const PERMISOS_POR_PLAN = {
  BASICO: {
    etiqueta: "Plan Básico",
    detalleDisciplinas: false,
    desgloseCategorias: false,
    entradasPartido: false,
    exportarReporte: false,
  },
  INTERMEDIO: {
    etiqueta: "Plan Intermedio",
    detalleDisciplinas: true,
    desgloseCategorias: false,
    entradasPartido: false,
    exportarReporte: false,
  },
  AVANZADO: {
    etiqueta: "Plan Avanzado",
    detalleDisciplinas: true,
    desgloseCategorias: true,
    entradasPartido: true,
    exportarReporte: true,
  },
};

function normalizarClavePlan(planRaw) {
  const clave = String(planRaw || "AVANZADO")
    .trim()
    .toUpperCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (["BASIC", "BASICO", "INICIAL", "STARTER"].includes(clave)) return "BASICO";
  if (["INTERMEDIO", "MEDIO", "PRO", "PLUS"].includes(clave)) return "INTERMEDIO";
  return "AVANZADO";
}

function resolverFuncionesPlan(club = {}, planProp = null) {
  const planCodigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || "AVANZADO"
  );
  const base = PERMISOS_POR_PLAN[planCodigo] || PERMISOS_POR_PLAN.AVANZADO;

  const custom =
    club.funciones_plan ||
    club.funcionesPlan ||
    club.features ||
    club.permisos_plan ||
    null;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    return {
      codigo: planCodigo,
      etiqueta: base.etiqueta,
      detalleDisciplinas: set.has("detalle_disciplinas") || set.has("disciplinas") || base.detalleDisciplinas,
      desgloseCategorias: set.has("desglose_categorias") || set.has("categorias") || base.desgloseCategorias,
      entradasPartido: set.has("entradas_partido") || set.has("entradas") || set.has("boleteria") || base.entradasPartido,
      exportarReporte: set.has("exportar") || set.has("exportar_reporte") || base.exportarReporte,
    };
  }

  if (custom && typeof custom === "object") {
    return {
      codigo: planCodigo,
      etiqueta: base.etiqueta,
      detalleDisciplinas:
        custom.detalleDisciplinas ?? custom.detalle_disciplinas ?? base.detalleDisciplinas,
      desgloseCategorias:
        custom.desgloseCategorias ?? custom.desglose_categorias ?? base.desgloseCategorias,
      entradasPartido:
        custom.entradasPartido ?? custom.entradas_partido ?? custom.entradas ?? base.entradasPartido,
      exportarReporte:
        custom.exportarReporte ?? custom.exportar_reporte ?? custom.exportar ?? base.exportarReporte,
    };
  }

  return {
    codigo: planCodigo,
    ...base,
  };
}

function generarOpcionesDeMes(cantidad = 12) {
  const opciones = [];
  const hoy = new Date();

  for (let i = 0; i < cantidad; i++) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    opciones.push({
      mes: fecha.getMonth() + 1,
      anio: fecha.getFullYear(),
      etiqueta: `${NOMBRES_MES[fecha.getMonth()]} ${fecha.getFullYear()}`
    });
  }
  return opciones;
}

function formatearMoneda(valor) {
  return `$${Number(valor || 0).toLocaleString("es-AR")}`;
}

export default function PanelFinanzas({
  datos,
  club = {},
  plan = null,
  clubesDisponibles = [],
  clubSeleccionado,
  setClubSeleccionado,
  mesSeleccionado,
  setMesSeleccionado,
  anioSeleccionado,
  setAnioSeleccionado,
  detalle,
  cargandoDetalle,
  errorDetalle,
  onExportar,
  onSolicitarUpgrade,
}) {
  const [categoriaAbierta, setCategoriaAbierta] = useState(null);
  const [entradasAbierto, setEntradasAbierto] = useState(false);

  const funciones = useMemo(() => resolverFuncionesPlan(club, plan), [club, plan]);

  const colorPrimario = club.colorPrimario || club.color_primario || "#0f172a";
  const colorSecundario = club.colorSecundario || club.color_secundario || "#334155";
  const colorAcento = club.colorAcento || club.color_acento || "#14b8a6";
  const nombreClub = club.nombre || club.name || "Panel Financiero";
  const logoClub = club.logoUrl || club.logo_url || "";

  const estiloTema = {
    "--fin-primary": colorPrimario,
    "--fin-secondary": colorSecundario,
    "--fin-accent": colorAcento,
  };

  const opcionesMes = generarOpcionesDeMes(12);
  const valorSelect = `${anioSeleccionado}-${String(mesSeleccionado).padStart(2, "0")}`;

  const handleCambiarMes = (e) => {
    const [anio, mes] = e.target.value.split("-").map(Number);
    setMesSeleccionado(mes);
    setAnioSeleccionado(anio);
  };

  const toggleCategoria = (nombre) => {
    if (!funciones.desgloseCategorias) return;
    setCategoriaAbierta(categoriaAbierta === nombre ? null : nombre);
  };

  const renderAvisoPlan = (tituloFuncion, descripcionFuncion) => (
    <div className={styles.bloqueoPlan}>
      <div>
        <strong>{tituloFuncion}</strong>
        <p>{descripcionFuncion}</p>
      </div>
      {typeof onSolicitarUpgrade === "function" ? (
        <button
          type="button"
          className={styles.btnUpgrade}
          onClick={() => onSolicitarUpgrade(funciones.codigo)}
        >
          Mejorar plan
        </button>
      ) : (
        <span className={styles.badgePlanRestringido}>Requiere plan superior</span>
      )}
    </div>
  );

  if (!datos) return null;

  const totalSocios = Number(datos.total_socios ?? 0);
  const habilitados = Number(datos.habilitados ?? 0);
  const suspendidos = Number(datos.suspendidos ?? 0);
  const denegados = Number(datos.denegados ?? 0);
  const totalCobradoMes = Number(datos.total_cobrado_mes ?? 0);
  const disciplinas = Array.isArray(detalle?.disciplinas) ? detalle.disciplinas : [];
  const totalEntradas = Number(
    detalle?.total_entradas ?? detalle?.ingresos_entradas ?? 0
  );

  return (
    <div className={styles.contenedor} style={estiloTema}>
      {/* Cabecera institucional y plan activo */}
      <div className={styles.topBar}>
        <div className={styles.identidadClub}>
          {logoClub ? (
            <img src={logoClub} alt={`Logo ${nombreClub}`} className={styles.logoClub} />
          ) : null}
          <div>
            <h2 className={styles.tituloPanel}>{nombreClub}</h2>
            <span className={styles.subtituloPanel}>Resumen de socios y recaudación</span>
          </div>
        </div>

        <div className={styles.accionesTop}>
          <span className={styles.badgePlan}>{funciones.etiqueta}</span>

          {typeof onExportar === "function" && (
            <button
              type="button"
              className={styles.btnExportar}
              disabled={!funciones.exportarReporte}
              title={
                funciones.exportarReporte
                  ? "Exportar detalle del mes"
                  : `Disponible en planes superiores a ${funciones.etiqueta}`
              }
              onClick={() => funciones.exportarReporte && onExportar()}
            >
              Exportar detalle
            </button>
          )}
        </div>
      </div>

      {/* Selector de club (solo cuando se pasan múltiples clubes) */}
      {Array.isArray(clubesDisponibles) && clubesDisponibles.length > 1 && setClubSeleccionado && (
        <div className={styles.selector} role="tablist" aria-label="Seleccionar institución">
          {clubesDisponibles.map((item) => {
            const idItem = item.slug || item.id;
            const activo = clubSeleccionado === idItem;
            return (
              <button
                key={idItem}
                type="button"
                className={`${styles.tab} ${activo ? styles.tabActivo : ""}`}
                onClick={() => setClubSeleccionado(idItem)}
              >
                {item.nombre || idItem}
              </button>
            );
          })}
        </div>
      )}

      {/* Selector de mes */}
      <div className={styles.selectorMesWrapper}>
        <label htmlFor="selector-mes-finanzas" className={styles.labelMes}>
          Período:
        </label>
        <select
          id="selector-mes-finanzas"
          className={styles.selectMes}
          value={valorSelect}
          onChange={handleCambiarMes}
        >
          {opcionesMes.map((op) => (
            <option
              key={`${op.anio}-${op.mes}`}
              value={`${op.anio}-${String(op.mes).padStart(2, "0")}`}
            >
              {op.etiqueta}
            </option>
          ))}
        </select>
      </div>

      {/* Tarjetas KPI */}
      <div className={styles.grid}>
        <div className={styles.card}>
          <p className={styles.label}>Total de socios</p>
          <p className={styles.valor}>{totalSocios}</p>
        </div>
        <div className={`${styles.card} ${styles.exito}`}>
          <p className={styles.label}>Habilitados</p>
          <p className={styles.valor}>{habilitados}</p>
        </div>
        <div className={`${styles.card} ${styles.advertencia}`}>
          <p className={styles.label}>Suspendidos</p>
          <p className={styles.valor}>{suspendidos}</p>
        </div>
        <div className={`${styles.card} ${styles.peligro}`}>
          <p className={styles.label}>Denegados</p>
          <p className={styles.valor}>{denegados}</p>
        </div>
        <div className={`${styles.card} ${styles.destacado}`}>
          <p className={styles.label}>Cobrado en el mes</p>
          <p className={styles.valor}>{formatearMoneda(totalCobradoMes)}</p>
        </div>
      </div>

      {/* Detalle financiero según plan */}
      <div className={styles.bloqueDetalle}>
        <div className={styles.encabezadoDetalle}>
          <h3 className={styles.titulo}>Detalle de ingresos</h3>
        </div>

        {!funciones.detalleDisciplinas ? (
          renderAvisoPlan(
            "Detalle por disciplina no incluido en tu plan",
            `Tu institución está en ${funciones.etiqueta}. Actualizá el plan para ver el desglose de recaudación por disciplina y categoría.`
          )
        ) : (
          <>
            {cargandoDetalle && (
              <p className={styles.cargandoTexto}>Cargando detalle financiero...</p>
            )}

            {errorDetalle && (
              <p className={styles.errorTexto}>{errorDetalle}</p>
            )}

            {detalle && !cargandoDetalle && (
              <>
                <div className={styles.totalGeneralBanda}>
                  <span>Total del mes seleccionado</span>
                  <strong>{formatearMoneda(detalle.total_general)}</strong>
                </div>

                <div className={styles.listaDisciplinas}>
                  {disciplinas.map((disc) => {
                    const abierta =
                      funciones.desgloseCategorias && categoriaAbierta === disc.nombre;
                    const categorias = Array.isArray(disc.categorias) ? disc.categorias : [];

                    return (
                      <div key={disc.nombre} className={styles.itemDisciplina}>
                        <button
                          type="button"
                          className={styles.cabeceraDisciplina}
                          onClick={() => toggleCategoria(disc.nombre)}
                          disabled={!funciones.desgloseCategorias}
                        >
                          <span className={styles.flecha}>
                            {funciones.desgloseCategorias ? (abierta ? "▾" : "▸") : "•"}
                          </span>
                          <span className={styles.nombreDisciplina}>{disc.nombre}</span>
                          {!funciones.desgloseCategorias && (
                            <span className={styles.chipPlanSuave}>Plan Avanzado</span>
                          )}
                          <span className={styles.totalDisciplina}>
                            {formatearMoneda(disc.total)}
                          </span>
                        </button>

                        {abierta && (
                          <div className={styles.tablaCategorias}>
                            <div className={styles.filaEncabezadoCategoria}>
                              <span>Categoría</span>
                              <span>Cuota pagada</span>
                              <span>Socio nuevo</span>
                              <span>Total</span>
                            </div>
                            {categorias.map((cat) => (
                              <div key={cat.id} className={styles.filaCategoria}>
                                <span className={styles.etiquetaCategoria}>{cat.etiqueta}</span>
                                <span data-label="Cuota pagada">
                                  {formatearMoneda(cat.ingreso_cuota)}
                                </span>
                                <span data-label="Socio nuevo">
                                  {formatearMoneda(cat.ingreso_nuevo_socio)}
                                </span>
                                <span
                                  data-label="Total"
                                  className={styles.totalCategoria}
                                >
                                  {formatearMoneda(cat.total)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Módulo de Entradas / Boletería condicionado por plan */}
                  <div className={styles.itemDisciplina}>
                    <button
                      type="button"
                      className={`${styles.cabeceraDisciplina} ${
                        !funciones.entradasPartido ? styles.cabeceraBloqueada : ""
                      }`}
                      onClick={() => setEntradasAbierto(!entradasAbierto)}
                    >
                      <span className={styles.flecha}>{entradasAbierto ? "▾" : "▸"}</span>
                      <span className={styles.nombreDisciplina}>Entradas y boletería</span>
                      {funciones.entradasPartido ? (
                        <span className={styles.totalDisciplina}>
                          {formatearMoneda(totalEntradas)}
                        </span>
                      ) : (
                        <span className={styles.chipProximamente}>Plan Avanzado</span>
                      )}
                    </button>

                    {entradasAbierto && (
                      <div className={styles.avisoDetalle}>
                        {funciones.entradasPartido
                          ? `Ingresos aprobados en boletería para el período: ${formatearMoneda(totalEntradas)}.`
                          : `El módulo de entradas y cobros con Mercado Pago requiere Plan Avanzado (actual: ${funciones.etiqueta}).`}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}