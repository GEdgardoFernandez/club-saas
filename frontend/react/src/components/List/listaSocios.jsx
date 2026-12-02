import { useMemo, useState } from 'react';
import styles from './listaSocios.module.css';
import ModificarSocio from '../ModalModificarSocio/ModalModificarSocio';
import CardSocio from '../cardSocio/cardSocio';
import ModalConfirmarEliminar from '../ModalConfirmarEliminar/ModalConfirmarEliminar';

const PERMISOS_POR_PLAN = {
  BASICO: {
    etiqueta: 'Plan Básico',
    verFicha: true,
    editarSocio: false,
    eliminarSocio: false,
    controlAptos: false,
    multidisciplina: false,
  },
  INTERMEDIO: {
    etiqueta: 'Plan Intermedio',
    verFicha: true,
    editarSocio: true,
    eliminarSocio: false,
    controlAptos: true,
    multidisciplina: true,
  },
  AVANZADO: {
    etiqueta: 'Plan Avanzado',
    verFicha: true,
    editarSocio: true,
    eliminarSocio: true,
    controlAptos: true,
    multidisciplina: true,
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

function resolverFuncionesPlan(club = {}, planProp = null) {
  const codigo = normalizarClavePlan(
    planProp || club.plan || club.plan_nombre || club.tipo_plan || 'AVANZADO'
  );
  const base = PERMISOS_POR_PLAN[codigo] || PERMISOS_POR_PLAN.AVANZADO;

  const custom =
    club.funciones_plan ||
    club.funcionesPlan ||
    club.features ||
    club.permisos_plan ||
    null;

  if (Array.isArray(custom)) {
    const set = new Set(custom.map((item) => String(item).toLowerCase()));
    return {
      codigo,
      etiqueta: base.etiqueta,
      verFicha: true,
      editarSocio: set.has('editar_socio') || set.has('socios_edicion') || base.editarSocio,
      eliminarSocio: set.has('eliminar_socio') || set.has('socios_baja') || base.eliminarSocio,
      controlAptos: set.has('control_aptos') || set.has('aptos') || base.controlAptos,
      multidisciplina: set.has('disciplinas') || base.multidisciplina,
    };
  }

  if (custom && typeof custom === 'object') {
    return {
      codigo,
      etiqueta: base.etiqueta,
      verFicha: custom.verFicha ?? true,
      editarSocio: custom.editarSocio ?? custom.editar_socio ?? base.editarSocio,
      eliminarSocio: custom.eliminarSocio ?? custom.eliminar_socio ?? base.eliminarSocio,
      controlAptos: custom.controlAptos ?? custom.control_aptos ?? base.controlAptos,
      multidisciplina: custom.multidisciplina ?? base.multidisciplina,
    };
  }

  return {
    codigo,
    ...base,
  };
}

function formatearNombreClub(socio, clubActivo) {
  if (clubActivo?.nombre) return clubActivo.nombre;
  if (socio?.club_nombre) return socio.club_nombre;
  if (socio?.club && typeof socio.club === 'object') {
    return socio.club.nombre || 'Institución';
  }
  if (typeof socio?.club === 'string' && socio.club.trim()) {
    return socio.club.trim();
  }
  return 'Institución';
}

function normalizarDisciplina(disciplina) {
  if (!disciplina) return null;
  const texto = typeof disciplina === 'object' ? disciplina.nombre || '' : String(disciplina);
  const sinAcentos = texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (sinAcentos === 'voley') return 'Vóley';
  if (sinAcentos === 'gimnasio') return 'Gimnasio';
  if (sinAcentos === 'newcom') return 'Newcom';
  if (sinAcentos === 'ninguno' || sinAcentos === '') return null;
  return texto;
}

export default function ListaSocios({
  socios = [],
  club = {},
  plan = null,
  onEliminarSocio,
  onRefrescar,
  onSolicitarUpgrade,
}) {
  const [socioAEditar, setSocioAEditar] = useState(null);
  const [modalAbierto, setModalAbierto] = useState(false);
  const [socioSeleccionado, setSocioSeleccionado] = useState(null);
  const [socioAEliminar, setSocioAEliminar] = useState(null);
  const [eliminando, setEliminando] = useState(false);
  const [avisoAccion, setAvisoAccion] = useState(null);

  const funciones = useMemo(() => resolverFuncionesPlan(club, plan), [club, plan]);

  const colorPrimario = club.colorPrimario || club.color_primario || '#0f172a';
  const colorSecundario = club.colorSecundario || club.color_secundario || '#334155';
  const colorAcento = club.colorAcento || club.color_acento || '#0d9488';
  const logoClub = club.logoUrl || club.logo_url || '';

  const estiloTema = {
    '--list-primary': colorPrimario,
    '--list-secondary': colorSecundario,
    '--list-accent': colorAcento,
  };

  const handleRefrescarDatos = () => {
    if (typeof onRefrescar === 'function') {
      onRefrescar();
    } else {
      window.location.reload();
    }
  };

  const manejarVerFicha = (socio) => {
    setSocioSeleccionado(socio);
    setModalAbierto(true);
  };

  const manejarEditar = (socio) => {
    if (!funciones.editarSocio) {
      setAvisoAccion({
        tipo: 'plan',
        texto: `La edición de socios requiere Plan Intermedio o superior (actual: ${funciones.etiqueta}).`,
      });
      return;
    }
    setAvisoAccion(null);
    setSocioAEditar(socio);
  };

  const manejarSolicitarEliminar = (socio) => {
    if (!funciones.eliminarSocio) {
      setAvisoAccion({
        tipo: 'plan',
        texto: `La baja de socios está disponible en Plan Avanzado (actual: ${funciones.etiqueta}).`,
      });
      return;
    }
    setAvisoAccion(null);
    setSocioAEliminar(socio);
  };

  const confirmarEliminar = async () => {
    if (!socioAEliminar || !onEliminarSocio) return;
    setEliminando(true);
    const resultado = await onEliminarSocio(socioAEliminar.id);
    setEliminando(false);

    if (resultado?.exito) {
      setSocioAEliminar(null);
      setAvisoAccion({
        tipo: 'ok',
        texto: 'Socio eliminado correctamente.',
      });
    } else {
      setAvisoAccion({
        tipo: 'error',
        texto: `No se pudo eliminar: ${resultado?.error || 'Error desconocido'}`,
      });
    }
  };

  const listaSegura = Array.isArray(socios) ? socios : [];

  return (
    <div className={styles.contenedorTabla} style={estiloTema}>
      <div className={styles.headerTabla}>
        <div className={styles.tituloGrupo}>
          {logoClub ? (
            <img src={logoClub} alt="" className={styles.logoMini} />
          ) : null}
          <div>
            <h3 className={styles.titulo}>Padrón de Socios</h3>
            <span className={styles.subtitulo}>
              {listaSegura.length}{' '}
              {listaSegura.length === 1 ? 'socio registrado' : 'socios registrados'}
            </span>
          </div>
        </div>

        <span className={styles.badgePlan}>{funciones.etiqueta}</span>
      </div>

      {avisoAccion && (
        <div
          role="status"
          className={`${styles.bannerAviso} ${
            avisoAccion.tipo === 'error'
              ? styles.bannerError
              : avisoAccion.tipo === 'ok'
              ? styles.bannerOk
              : styles.bannerPlan
          }`}
        >
          <span>{avisoAccion.texto}</span>
          <div className={styles.bannerAcciones}>
            {avisoAccion.tipo === 'plan' && typeof onSolicitarUpgrade === 'function' && (
              <button
                type="button"
                className={styles.btnUpgradeMini}
                onClick={() => onSolicitarUpgrade(funciones.codigo)}
              >
                Mejorar plan
              </button>
            )}
            <button
              type="button"
              className={styles.btnCerrarAviso}
              onClick={() => setAvisoAccion(null)}
              aria-label="Cerrar aviso"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      <div className={styles.scrollTabla}>
        <table className={styles.tabla}>
          <thead>
            <tr className={styles.encabezado}>
              <th>Nombre y Apellido</th>
              <th>DNI / N° Socio</th>
              <th>Institución</th>
              {funciones.multidisciplina && <th>Disciplina</th>}
              <th>Teléfono</th>
              <th>Email</th>
              <th>Estado</th>
              <th className={styles.colAccion}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {listaSegura.map((socio) => {
              const estadoActual = String(
                socio.estado_dinamico || socio.estado || ''
              ).toUpperCase();

              const cuotaAlDia =
                estadoActual === 'HABILITADO' ||
                estadoActual === 'AL DIA' ||
                estadoActual === 'AL DÍA';

              const aptosOk =
                Boolean(socio.apto_medico ?? socio.aptoMedico) &&
                Boolean(socio.apto_comportamiento ?? socio.aptoComportamiento);

              const todoEnRegla = funciones.controlAptos
                ? cuotaAlDia && aptosOk
                : cuotaAlDia;

              return (
                <tr key={socio.id} className={styles.fila}>
                  <td className={styles.nombre}>
                    <strong>{socio.nombre_apellido || socio.nombre || 'Sin Nombre'}</strong>
                  </td>

                  <td>
                    <div className={styles.docCell}>
                      <span>{socio.dni || '---'}</span>
                      {socio.numero_socio ? (
                        <small className={styles.numSocio}>{socio.numero_socio}</small>
                      ) : null}
                    </div>
                  </td>

                  <td>
                    <span className={styles.clubBadge}>
                      {formatearNombreClub(socio, club)}
                    </span>
                  </td>

                  {funciones.multidisciplina && (
                    <td>{normalizarDisciplina(socio.disciplina) || 'Sin disciplina'}</td>
                  )}

                  <td>{socio.telefono || socio.phone_number || 'Sin teléfono'}</td>

                  <td>{socio.email || socio.mail || 'No registrado'}</td>

                  <td>
                    <span
                      className={`${styles.estadoPill} ${
                        todoEnRegla ? styles.estadoOk : styles.estadoAlerta
                      }`}
                    >
                      {todoEnRegla
                        ? 'Al día'
                        : funciones.controlAptos
                        ? 'Incompleto / Vencido'
                        : 'Cuota vencida'}
                    </span>
                  </td>

                  <td className={styles.colAccion}>
                    <div className={styles.accionesCelda}>
                      <button
                        type="button"
                        className={`${styles.btnAccion} ${styles.btnVer}`}
                        onClick={() => manejarVerFicha(socio)}
                      >
                        Ver
                      </button>

                      <button
                        type="button"
                        className={`${styles.btnAccion} ${
                          todoEnRegla ? styles.btnAlDia : styles.btnVencido
                        } ${!funciones.editarSocio ? styles.btnBloqueado : ''}`}
                        onClick={() => manejarEditar(socio)}
                        title={
                          funciones.editarSocio
                            ? 'Modificar datos del socio'
                            : `Disponible desde Plan Intermedio`
                        }
                      >
                        Modificar
                      </button>

                      {onEliminarSocio && (
                        <button
                          type="button"
                          className={`${styles.btnEliminarFila} ${
                            !funciones.eliminarSocio ? styles.btnBloqueado : ''
                          }`}
                          onClick={() => manejarSolicitarEliminar(socio)}
                          title={
                            funciones.eliminarSocio
                              ? 'Eliminar socio'
                              : 'Disponible en Plan Avanzado'
                          }
                          aria-label={`Eliminar a ${socio.nombre_apellido || 'socio'}`}
                        >
                          🗑️
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {listaSegura.length === 0 && (
        <p className={styles.sinDatos}>
          No se encontraron socios con los filtros aplicados.
        </p>
      )}

      {socioAEditar && (
        <ModificarSocio
          socio={socioAEditar}
          club={club}
          onClose={() => setSocioAEditar(null)}
          onSocioActualizado={handleRefrescarDatos}
        />
      )}

      <CardSocio
        isOpen={modalAbierto}
        onClose={() => setModalAbierto(false)}
        socio={socioSeleccionado}
        club={club}
      />

      <ModalConfirmarEliminar
        socio={socioAEliminar}
        club={club}
        eliminando={eliminando}
        onCancelar={() => setSocioAEliminar(null)}
        onConfirmar={confirmarEliminar}
      />
    </div>
  );
}