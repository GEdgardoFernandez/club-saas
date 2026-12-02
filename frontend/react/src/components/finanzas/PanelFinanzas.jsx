import { useState } from "react";
import styles from "./panelFinanzas.module.css";

const NOMBRES_MES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
];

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

export default function PanelFinanzas({
  datos,
  clubSeleccionado,
  setClubSeleccionado,
  mesSeleccionado,
  setMesSeleccionado,
  anioSeleccionado,
  setAnioSeleccionado,
  detalle,
  cargandoDetalle,
  errorDetalle
}) {
  const [categoriaAbierta, setCategoriaAbierta] = useState(null);
  const [entradasAbierto, setEntradasAbierto] = useState(false);

  const opcionesMes = generarOpcionesDeMes(12);
  const valorSelect = `${anioSeleccionado}-${String(mesSeleccionado).padStart(2, "0")}`;

  const handleCambiarMes = (e) => {
    const [anio, mes] = e.target.value.split("-").map(Number);
    setMesSeleccionado(mes);
    setAnioSeleccionado(anio);
  };

  const toggleCategoria = (nombre) => {
    setCategoriaAbierta(categoriaAbierta === nombre ? null : nombre);
  };

  if (!datos) return null;

  return (
    <div className={styles.contenedor}>

      {/* Selector de club */}
      <div className={styles.selector}>
        <button
          className={`${styles.tab} ${clubSeleccionado === 'codeva' ? styles.tabActivo : ''}`}
          onClick={() => setClubSeleccionado('codeva')}
        >
          CODEBA
        </button>
        <button
          className={`${styles.tab} ${clubSeleccionado === 'unap' ? styles.tabActivo : ''}`}
          onClick={() => setClubSeleccionado('unap')}
        >
          UNAV
        </button>
        <button
          className={`${styles.tab} ${clubSeleccionado === 'total' ? styles.tabActivo : ''}`}
          onClick={() => setClubSeleccionado('total')}
        >
          Total
        </button>
      </div>

      {/* Selector de mes (afecta tanto las tarjetas de arriba como el detalle) */}
      <div className={styles.selectorMesWrapper}>
        <select
          className={styles.selectMes}
          value={valorSelect}
          onChange={handleCambiarMes}
        >
          {opcionesMes.map((op) => (
            <option key={`${op.anio}-${op.mes}`} value={`${op.anio}-${String(op.mes).padStart(2, "0")}`}>
              {op.etiqueta}
            </option>
          ))}
        </select>
      </div>

      {/* Tarjetas de números */}
      <div className={styles.grid}>
        <div className={styles.card}>
          <p className={styles.label}>Total de socios</p>
          <p className={styles.valor}>{datos.total_socios}</p>
        </div>
        <div className={`${styles.card} ${styles.exito}`}>
          <p className={styles.label}>Habilitados</p>
          <p className={styles.valor}>{datos.habilitados}</p>
        </div>
        <div className={`${styles.card} ${styles.advertencia}`}>
          <p className={styles.label}>Suspendidos</p>
          <p className={styles.valor}>{datos.suspendidos}</p>
        </div>
        <div className={`${styles.card} ${styles.peligro}`}>
          <p className={styles.label}>Denegados</p>
          <p className={styles.valor}>{datos.denegados}</p>
        </div>
        <div className={`${styles.card} ${styles.destacado}`}>
          <p className={styles.label}>Cobrado en el mes</p>
          <p className={styles.valor}>${datos.total_cobrado_mes.toLocaleString('es-AR')}</p>
        </div>
      </div>

      {/* ── Detalle financiero por disciplina ── */}
      <div className={styles.bloqueDetalle}>
        <div className={styles.encabezadoDetalle}>
          <h3 className={styles.titulo}>Ingresos por disciplina</h3>
        </div>

        {cargandoDetalle && (
          <p className={styles.cargandoTexto}>Cargando detalle financiero...</p>
        )}

        {errorDetalle && (
          <p className={styles.errorTexto}>⚠️ {errorDetalle}</p>
        )}

        {detalle && !cargandoDetalle && (
          <>
            <div className={styles.totalGeneralBanda}>
              <span>Total del mes seleccionado</span>
              <strong>${detalle.total_general.toLocaleString('es-AR')}</strong>
            </div>

            <div className={styles.listaDisciplinas}>
              {detalle.disciplinas.map((disc) => {
                const abierta = categoriaAbierta === disc.nombre;
                return (
                  <div key={disc.nombre} className={styles.itemDisciplina}>
                    <button
                      className={styles.cabeceraDisciplina}
                      onClick={() => toggleCategoria(disc.nombre)}
                    >
                      <span className={styles.flecha}>{abierta ? '▾' : '▸'}</span>
                      <span className={styles.nombreDisciplina}>{disc.nombre}</span>
                      <span className={styles.totalDisciplina}>
                        ${disc.total.toLocaleString('es-AR')}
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
                        {disc.categorias.map((cat) => (
                          <div key={cat.id} className={styles.filaCategoria}>
                            <span className={styles.etiquetaCategoria}>{cat.etiqueta}</span>
                            <span>${cat.ingreso_cuota.toLocaleString('es-AR')}</span>
                            <span>${cat.ingreso_nuevo_socio.toLocaleString('es-AR')}</span>
                            <span className={styles.totalCategoria}>
                              ${cat.total.toLocaleString('es-AR')}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* ── Placeholder: Entradas por partidos (a terminar más adelante) ── */}
              <div className={styles.itemDisciplina}>
                <button
                  className={`${styles.cabeceraDisciplina} ${styles.cabeceraProximamente}`}
                  onClick={() => setEntradasAbierto(!entradasAbierto)}
                >
                  <span className={styles.flecha}>{entradasAbierto ? '▾' : '▸'}</span>
                  <span className={styles.nombreDisciplina}>Entradas por partidos</span>
                  <span className={styles.chipProximamente}>Próximamente</span>
                </button>

                {entradasAbierto && (
                  <div className={styles.avisoProximamente}>
                    Esta sección va a mostrar los ingresos por venta de entradas a partidos
                    una vez que se termine de integrar el cobro con Mercado Pago.
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 💡 Ideas para seguir mejorando este panel más adelante:
          - Un mini gráfico de barras comparando el total de cada disciplina
          - Exportar el detalle del mes a Excel/PDF
          - Comparar el mes seleccionado contra el mes anterior (↑ / ↓ %) */}
    </div>
  );
}