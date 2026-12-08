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
  return `$${Number(valor || 0).toLocaleString("es-AR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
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
  const [mostrarTodosDeudores, setMostrarTodosDeudores] = useState(false);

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

  // Métricas de socios y deudas
  const totalSocios = Number(datos.total_socios ?? 0);
  const habilitados = Number(datos.habilitados ?? 0);
  const suspendidos = Number(datos.suspendidos ?? 0);
  const denegados = Number(datos.denegados ?? 0);

  const deudores = Array.isArray(datos.deudores) ? datos.deudores : [];
  const cantidadSociosConDeuda = Number(
    datos.cantidad_socios_con_deuda ?? deudores.length
  );
  const montoTotalAdeudado = Number(datos.monto_total_adeudado ?? 0);

  // Ingresos del mes
  const totalIngresosMes = Number(datos.total_cobrado_mes ?? 0);
  const cantidadCuotasPagas = Number(datos.cantidad_cuotas_pagas ?? 0);
  const desgloseIngresos = datos.ingresos_desglose || {};
  const ingresosCuotasDisciplinas = Number(desgloseIngresos.cuotas_disciplinas ?? totalIngresosMes);
  const ingresosGimnasio = Number(desgloseIngresos.membresias_gimnasio ?? 0);
  const ingresosEntradas = Number(
    desgloseIngresos.venta_entradas ?? detalle?.total_entradas ?? 0
  );
  const cantidadEntradas = Number(desgloseIngresos.cantidad_entradas ?? 0);

  // Egresos y balance
  const totalEgresosMes = Number(datos.total_egresos_mes ?? 0);
  const egresosPendientesMes = Number(datos.egresos_pendientes_mes ?? 0);
  const categoriasEgresos = Array.isArray(datos.egresos?.categorias)
    ? datos.egresos.categorias
    : [];
  const balanceNetoMes = Number(
    datos.balance_neto_mes ?? totalIngresosMes - totalEgresosMes
  );

  const disciplinas = Array.isArray(detalle?.disciplinas) ? detalle.disciplinas : [];
  const deudoresVisibles = mostrarTodosDeudores ? deudores : deudores.slice(0, 8);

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
            <span className={styles.subtituloPanel}>
              Ingresos, deudas de socios, egresos y balance del período
            </span>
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

      {/* 1. Resumen Financiero Principal (Ingresos, Egresos, Balance y Deuda Total) */}
      <div className={styles.grid}>
        <div className={`${styles.card} ${styles.exito}`}>
          <p className={styles.label}>Ingresos del mes</p>
          <p className={styles.valor}>{formatearMoneda(totalIngresosMes)}</p>
          <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
            {cantidadCuotasPagas} cuotas pagas
            {cantidadEntradas > 0 ? ` + ${cantidadEntradas} entradas` : ""}
          </span>
        </div>

        <div className={`${styles.card} ${styles.advertencia}`}>
          <p className={styles.label}>Egresos del mes</p>
          <p className={styles.valor}>{formatearMoneda(totalEgresosMes)}</p>
          <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
            Profesores{egresosPendientesMes > 0 ? ` (${formatearMoneda(egresosPendientesMes)} pend.)` : ""}
          </span>
        </div>

        <div className={`${styles.card} ${styles.destacado}`}>
          <p className={styles.label}>Balance neto</p>
          <p
            className={styles.valor}
            style={{ color: balanceNetoMes < 0 ? "#dc2626" : undefined }}
          >
            {formatearMoneda(balanceNetoMes)}
          </p>
          <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
            Ingresos menos egresos pagados
          </span>
        </div>

        <div className={`${styles.card} ${styles.peligro}`}>
          <p className={styles.label}>Total adeudado ({cantidadSociosConDeuda} socios)</p>
          <p className={styles.valor}>{formatearMoneda(montoTotalAdeudado)}</p>
          <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
            {suspendidos} suspendidos · {denegados} denegados
          </span>
        </div>
      </div>

      {/* 2. Desglose de Ingresos por Origen */}
      <div className={styles.bloqueDetalle} style={{ marginTop: "20px" }}>
        <div className={styles.encabezadoDetalle}>
          <h3 className={styles.titulo}>Origen de los ingresos del mes</h3>
        </div>

        <div className={styles.grid} style={{ marginTop: "12px" }}>
          <div className={styles.card}>
            <p className={styles.label}>Cuotas de disciplinas</p>
            <p className={styles.valor}>{formatearMoneda(ingresosCuotasDisciplinas)}</p>
          </div>

          <div className={styles.card}>
            <p className={styles.label}>Membresías de gimnasio</p>
            <p className={styles.valor}>{formatearMoneda(ingresosGimnasio)}</p>
          </div>

          <div className={styles.card}>
            <p className={styles.label}>Venta de entradas</p>
            <p className={styles.valor}>{formatearMoneda(ingresosEntradas)}</p>
            <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
              {cantidadEntradas} entradas vendidas
            </span>
          </div>

          <div className={styles.card}>
            <p className={styles.label}>Padrón activo</p>
            <p className={styles.valor}>{totalSocios}</p>
            <span style={{ fontSize: "0.78rem", color: "#16a34a" }}>
              {habilitados} al día
            </span>
          </div>
        </div>
      </div>

      {/* 3. Socios con Deuda (Cuotas impagas) */}
      <div className={styles.bloqueDetalle} style={{ marginTop: "20px" }}>
        <div className={styles.encabezadoDetalle}>
          <h3 className={styles.titulo}>
            Socios con deuda ({cantidadSociosConDeuda}) — Total: {formatearMoneda(montoTotalAdeudado)}
          </h3>
          {deudores.length > 8 && (
            <button
              type="button"
              className={styles.btnExportar}
              onClick={() => setMostrarTodosDeudores((prev) => !prev)}
            >
              {mostrarTodosDeudores ? "Ver menos" : `Ver todos (${deudores.length})`}
            </button>
          )}
        </div>

        {deudores.length === 0 ? (
          <p style={{ color: "#16a34a", fontWeight: 600, margin: "12px 0 0" }}>
            ¡Excelente! No hay socios con cuotas adeudadas en este momento.
          </p>
        ) : (
          <div style={{ overflowX: "auto", marginTop: "12px" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.9rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#475569" }}>
                  <th style={{ padding: "10px 8px" }}>Socio</th>
                  <th style={{ padding: "10px 8px" }}>Actividad</th>
                  <th style={{ padding: "10px 8px" }}>Estado</th>
                  <th style={{ padding: "10px 8px" }}>Vencimiento</th>
                  <th style={{ padding: "10px 8px" }}>Cuotas</th>
                  <th style={{ padding: "10px 8px" }}>Monto adeudado</th>
                  <th style={{ padding: "10px 8px" }}>Contacto</th>
                </tr>
              </thead>
              <tbody>
                {deudoresVisibles.map((d) => {
                  const telLimpio = String(d.telefono || "").replace(/\D/g, "");
                  const textoWa = encodeURIComponent(
                    `Hola ${d.nombre}, te recordamos desde ${nombreClub} que tenés un saldo pendiente de ${formatearMoneda(d.monto_adeudado)} correspondiente a tu cuota.`
                  );
                  return (
                    <tr key={d.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                      <td style={{ padding: "10px 8px", fontWeight: 600 }}>
                        {d.nombre}{" "}
                        <span style={{ color: "#64748b", fontWeight: 400 }}>
                          ({d.numero_socio})
                        </span>
                      </td>
                      <td style={{ padding: "10px 8px" }}>{d.disciplina}</td>
                      <td style={{ padding: "10px 8px" }}>
                        <span
                          style={{
                            padding: "3px 8px",
                            borderRadius: "999px",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            backgroundColor: d.estado === "DENEGADO" ? "#fee2e2" : "#fef3c7",
                            color: d.estado === "DENEGADO" ? "#991b1b" : "#92400e",
                          }}
                        >
                          {d.estado}
                        </span>
                      </td>
                      <td style={{ padding: "10px 8px" }}>{d.fecha_vencimiento || "—"}</td>
                      <td style={{ padding: "10px 8px" }}>{d.cuotas_adeudadas}</td>
                      <td style={{ padding: "10px 8px", fontWeight: 700, color: "#dc2626" }}>
                        {formatearMoneda(d.monto_adeudado)}
                      </td>
                      <td style={{ padding: "10px 8px" }}>
                        {telLimpio ? (
                          <a
                            href={`https://wa.me/${telLimpio}?text=${textoWa}`}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              color: "#0284c7",
                              fontWeight: 600,
                              textDecoration: "none",
                            }}
                          >
                            WhatsApp
                          </a>
                        ) : (
                          <span style={{ color: "#94a3b8" }}>Sin teléfono</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Egresos del período (Profesores + preparado para Maestranza y Buffet) */}
      <div className={styles.bloqueDetalle} style={{ marginTop: "20px" }}>
        <div className={styles.encabezadoDetalle}>
          <h3 className={styles.titulo}>Egresos del período</h3>
          <span style={{ fontSize: "0.82rem", color: "#64748b" }}>
            Pagado: <strong>{formatearMoneda(totalEgresosMes)}</strong>
            {egresosPendientesMes > 0 && (
              <> · Pendiente de pago: <strong>{formatearMoneda(egresosPendientesMes)}</strong></>
            )}
          </span>
        </div>

        {categoriasEgresos.map((cat) => (
          <div key={cat.codigo} style={{ marginTop: "12px" }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "10px 14px",
                backgroundColor: "#f8fafc",
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
              }}
            >
              <strong>{cat.nombre}</strong>
              <span>
                Pagado: <strong>{formatearMoneda(cat.pagado)}</strong>
                {cat.pendiente > 0 ? ` | Pendiente: ${formatearMoneda(cat.pendiente)}` : ""}
              </span>
            </div>

            {Array.isArray(cat.items) && cat.items.length > 0 ? (
              <div style={{ overflowX: "auto", marginTop: "8px" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#475569" }}>
                      <th style={{ padding: "8px" }}>Profesor</th>
                      <th style={{ padding: "8px" }}>Horas registradas</th>
                      <th style={{ padding: "8px" }}>Monto</th>
                      <th style={{ padding: "8px" }}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cat.items.map((item) => (
                      <tr key={item.id} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: "8px", fontWeight: 600 }}>{item.profesor}</td>
                        <td style={{ padding: "8px" }}>{item.total_horas} hs</td>
                        <td style={{ padding: "8px", fontWeight: 600 }}>{formatearMoneda(item.monto)}</td>
                        <td style={{ padding: "8px" }}>
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: "999px",
                              fontSize: "0.75rem",
                              fontWeight: 700,
                              backgroundColor: item.pagado ? "#dcfce7" : "#fef3c7",
                              color: item.pagado ? "#166534" : "#92400e",
                            }}
                          >
                            {item.pagado ? "PAGADO" : "PENDIENTE"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ fontSize: "0.85rem", color: "#64748b", margin: "8px 4px 0" }}>
                No hay liquidaciones registradas para este período.
              </p>
            )}
          </div>
        ))}
      </div>

      {/* 5. Detalle financiero por disciplina y categoría según plan */}
      <div className={styles.bloqueDetalle} style={{ marginTop: "20px" }}>
        <div className={styles.encabezadoDetalle}>
          <h3 className={styles.titulo}>Detalle de ingresos por disciplina</h3>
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
                  <span>Total recaudado del mes (disciplinas + entradas)</span>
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
                          {formatearMoneda(ingresosEntradas)}
                        </span>
                      ) : (
                        <span className={styles.chipProximamente}>Plan Avanzado</span>
                      )}
                    </button>

                    {entradasAbierto && (
                      <div className={styles.avisoDetalle}>
                        {funciones.entradasPartido
                          ? `Ingresos aprobados en boletería para el período: ${formatearMoneda(ingresosEntradas)} (${cantidadEntradas} entradas).`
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