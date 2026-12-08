import { useState, useEffect, useMemo, useCallback } from 'react';
import Navbar from '../components/navBar/navBar';
import styles from './AdminClubes.module.css';

const PLANES = ['BASICO', 'INTERMEDIO', 'AVANZADO'];
const ESTADOS = ['ACTIVO', 'SUSPENDIDO', 'VENCIDO'];

const ETIQUETAS_PLAN = {
  BASICO: 'Plan Básico',
  INTERMEDIO: 'Plan Intermedio',
  AVANZADO: 'Plan Avanzado',
};

const FORM_VACIO = {
  id: null,
  nombre: '',
  slug: '',
  prefijo_socio: '',
  plan: 'INTERMEDIO',
  estado_suscripcion: 'ACTIVO',
  vencimiento_membresia: '',
  motivo_suspension: '',
  color_primario: '#0f172a',
  color_secundario: '#334155',
  color_acento: '#0284c7',
  admin_nombre: '',
  admin_email: '',
  admin_password: '',
};

function generarSlug(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sumar30Dias(fechaStr) {
  const base = fechaStr ? new Date(`${fechaStr}T12:00:00`) : new Date();
  const hoy = new Date();
  const referencia = base > hoy ? base : hoy;
  referencia.setDate(referencia.getDate() + 30);
  return referencia.toISOString().slice(0, 10);
}

export default function AdminClubes({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const [clubes, setClubes] = useState([]);
  const [cargando, setCargando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [busqueda, setBusqueda] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [filtroPlan, setFiltroPlan] = useState('TODOS');

  const [modalAbierto, setModalAbierto] = useState(false);
  const [form, setForm] = useState(FORM_VACIO);
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null);

  const apiUrl =
    clubProp?.apiUrl ||
    clubProp?.api_url ||
    import.meta.env.VITE_API_URL ||
    'http://localhost:5000';

  const getHeaders = useCallback(() => {
    const token =
      typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
    return {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  }, []);

  const cargarClubes = useCallback(async () => {
    setCargando(true);
    try {
      const res = await fetch(`${apiUrl}/admin/clubes`, {
        headers: getHeaders(),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tipo: 'error',
          texto: data?.error || 'No se pudieron cargar los clubes desde el servidor.',
        });
        return;
      }
      const lista = Array.isArray(data) ? data : data?.clubes || [];
      setClubes(lista);
    } catch {
      setFeedback({
        tipo: 'error',
        texto: 'Error de conexión con el servidor al listar clubes.',
      });
    } finally {
      setCargando(false);
    }
  }, [apiUrl, getHeaders]);

  useEffect(() => {
    cargarClubes();
  }, [cargarClubes]);

  const abrirNuevo = () => {
    setForm({
      ...FORM_VACIO,
      vencimiento_membresia: sumar30Dias(''),
    });
    setModalAbierto(true);
    setFeedback(null);
  };

  const abrirEditar = (item) => {
    setForm({
      id: item.id,
      nombre: item.nombre || '',
      slug: item.slug || '',
      prefijo_socio: item.prefijo_socio || '',
      plan: item.plan || item.plan_saas || 'INTERMEDIO',
      estado_suscripcion: item.estado_suscripcion || 'ACTIVO',
      vencimiento_membresia: item.vencimiento_membresia
        ? String(item.vencimiento_membresia).slice(0, 10)
        : '',
      motivo_suspension: item.motivo_suspension || '',
      color_primario: item.color_primario || '#0f172a',
      color_secundario: item.color_secundario || '#334155',
      color_acento: item.color_acento || '#0284c7',
      admin_nombre: '',
      admin_email: '',
      admin_password: '',
    });
    setModalAbierto(true);
    setFeedback(null);
  };

  const handleNombreChange = (e) => {
    const valor = e.target.value;
    setForm((prev) => ({
      ...prev,
      nombre: valor,
      slug: prev.id ? prev.slug : generarSlug(valor),
    }));
  };

  const guardarClub = async (e) => {
    e.preventDefault();
    const nombreLimpio = form.nombre.trim();
    const slugLimpio = generarSlug(form.slug || form.nombre);

    if (!nombreLimpio || !slugLimpio) {
      setFeedback({
        tipo: 'error',
        texto: 'Completá el nombre y el identificador (slug) del club.',
      });
      return;
    }

    if (!form.id && form.admin_email && !form.admin_password) {
      setFeedback({
        tipo: 'error',
        texto: 'Ingresá una contraseña inicial para el administrador del club.',
      });
      return;
    }

    setGuardando(true);
    setFeedback(null);

    const payload = {
      ...form,
      nombre: nombreLimpio,
      slug: slugLimpio,
      motivo_suspension:
        form.estado_suscripcion === 'SUSPENDIDO'
          ? form.motivo_suspension.trim() || 'Falta de pago de membresía'
          : '',
    };

    try {
      const esEdicion = Boolean(form.id);
      const url = esEdicion
        ? `${apiUrl}/admin/clubes/${form.id}`
        : `${apiUrl}/admin/clubes`;

      const res = await fetch(url, {
        method: esEdicion ? 'PUT' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({
          tipo: 'error',
          texto: data.error || 'No se pudo guardar el club.',
        });
        return;
      }

      const itemFinal = data?.club || payload;
      setClubes((prev) =>
        esEdicion
          ? prev.map((c) => (c.id === form.id ? { ...c, ...itemFinal } : c))
          : [...prev, itemFinal]
      );
      setModalAbierto(false);
      setFeedback({
        tipo: 'ok',
        texto: esEdicion
          ? 'Club actualizado correctamente.'
          : form.admin_email
          ? `Club creado junto con el usuario admin (${form.admin_email}).`
          : 'Club creado correctamente.',
      });
    } catch {
      setFeedback({
        tipo: 'error',
        texto: 'Error de red al guardar el club.',
      });
    } finally {
      setGuardando(false);
    }
  };

  const renovar30Dias = async (item) => {
    const nuevaFecha = sumar30Dias(item.vencimiento_membresia);
    try {
      const res = await fetch(`${apiUrl}/admin/clubes/${item.id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({
          estado_suscripcion: 'ACTIVO',
          vencimiento_membresia: nuevaFecha,
          motivo_suspension: '',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ tipo: 'error', texto: data.error || 'Error al renovar membresía.' });
        return;
      }
      setClubes((prev) =>
        prev.map((c) =>
          c.id === item.id
            ? {
                ...c,
                estado_suscripcion: 'ACTIVO',
                vencimiento_membresia: nuevaFecha,
                motivo_suspension: '',
              }
            : c
        )
      );
      setFeedback({
        tipo: 'ok',
        texto: `Membresía de ${item.nombre} renovada hasta el ${nuevaFecha}.`,
      });
    } catch {
      setFeedback({ tipo: 'error', texto: 'Error de conexión al renovar.' });
    }
  };

  const toggleSuspension = async (item) => {
    const suspender = item.estado_suscripcion !== 'SUSPENDIDO';
    const nuevoEstado = suspender ? 'SUSPENDIDO' : 'ACTIVO';
    const motivo = suspender
      ? item.motivo_suspension || 'Falta de pago de membresía'
      : '';

    try {
      const res = await fetch(`${apiUrl}/admin/clubes/${item.id}/estado`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({
          estado_suscripcion: nuevoEstado,
          motivo_suspension: motivo,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ tipo: 'error', texto: data.error || 'Error al cambiar el estado.' });
        return;
      }

      setClubes((prev) =>
        prev.map((c) =>
          c.id === item.id
            ? { ...c, estado_suscripcion: nuevoEstado, motivo_suspension: motivo }
            : c
        )
      );
      setFeedback({
        tipo: 'ok',
        texto: suspender
          ? `Servicio suspendido para ${item.nombre}.`
          : `Servicio reactivado para ${item.nombre}.`,
      });
    } catch {
      setFeedback({ tipo: 'error', texto: 'Error de conexión al cambiar estado.' });
    }
  };

  const eliminarClub = async (id) => {
    try {
      const res = await fetch(`${apiUrl}/admin/clubes/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setConfirmarEliminarId(null);
        setFeedback({
          tipo: 'error',
          texto: data.error || 'No se pudo eliminar el club.',
        });
        return;
      }

      setClubes((prev) => prev.filter((c) => c.id !== id));
      setConfirmarEliminarId(null);
      setFeedback({ tipo: 'ok', texto: 'Club eliminado correctamente.' });
    } catch {
      setFeedback({ tipo: 'error', texto: 'Error de conexión al eliminar.' });
    }
  };

  const clubesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clubes.filter((item) => {
      const planItem = item.plan || item.plan_saas;
      const coincideTexto =
        !q ||
        String(item.nombre || '').toLowerCase().includes(q) ||
        String(item.slug || '').toLowerCase().includes(q);
      const coincideEstado =
        filtroEstado === 'TODOS' || item.estado_suscripcion === filtroEstado;
      const coincidePlan = filtroPlan === 'TODOS' || planItem === filtroPlan;
      return coincideTexto && coincideEstado && coincidePlan;
    });
  }, [clubes, busqueda, filtroEstado, filtroPlan]);

  const resumen = useMemo(() => {
    const total = clubes.length;
    const activos = clubes.filter((c) => c.estado_suscripcion === 'ACTIVO').length;
    const suspendidos = clubes.filter(
      (c) => c.estado_suscripcion === 'SUSPENDIDO'
    ).length;
    const vencidos = clubes.filter(
      (c) => c.estado_suscripcion === 'VENCIDO'
    ).length;
    return { total, activos, suspendidos, vencidos };
  }, [clubes]);

  const colorPrimario = clubProp?.colorPrimario || clubProp?.color_primario || '#0f172a';
  const colorSecundario =
    clubProp?.colorSecundario || clubProp?.color_secundario || '#334155';
  const colorAcento = clubProp?.colorAcento || clubProp?.color_acento || '#0284c7';

  const estiloPagina = {
    '--adm-primary': colorPrimario,
    '--adm-secondary': colorSecundario,
    '--adm-accent': colorAcento,
  };

  return (
    <div className={styles.page} style={estiloPagina}>
      <Navbar
        club={{ ...clubProp, nombre: clubProp?.nombre || 'Panel SuperAdmin' }}
        plan={planProp || 'AVANZADO'}
        onSolicitarUpgrade={onSolicitarUpgrade}
      />

      <div className={styles.container}>
        <div className={styles.topHeader}>
          <div>
            <h2 className={styles.titulo}>Gestión de Clubes y Membresías</h2>
            <p className={styles.subtitulo}>
              Administrá planes, vencimientos, suspensión por falta de pago y altas de clubes
            </p>
          </div>

          <button
            type="button"
            className={styles.btnPrimary}
            onClick={abrirNuevo}
          >
            + Nuevo Club
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`${styles.feedback} ${
              feedback.tipo === 'ok' ? styles.feedbackOk : styles.feedbackError
            }`}
          >
            {feedback.texto}
          </div>
        )}

        <div className={styles.kpiGrid}>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Total clubes</span>
            <strong className={styles.kpiValue}>{resumen.total}</strong>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Activos</span>
            <strong className={`${styles.kpiValue} ${styles.textOk}`}>
              {resumen.activos}
            </strong>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Suspendidos</span>
            <strong className={`${styles.kpiValue} ${styles.textDanger}`}>
              {resumen.suspendidos}
            </strong>
          </div>
          <div className={styles.kpiCard}>
            <span className={styles.kpiLabel}>Vencidos</span>
            <strong className={`${styles.kpiValue} ${styles.textWarn}`}>
              {resumen.vencidos}
            </strong>
          </div>
        </div>

        <div className={styles.filtrosBar}>
          <input
            type="text"
            className={styles.inputBuscar}
            placeholder="Buscar por nombre o slug..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />

          <select
            className={styles.selectFiltro}
            value={filtroEstado}
            onChange={(e) => setFiltroEstado(e.target.value)}
            aria-label="Filtrar por estado de membresía"
          >
            <option value="TODOS">Todos los estados</option>
            {ESTADOS.map((est) => (
              <option key={est} value={est}>
                {est}
              </option>
            ))}
          </select>

          <select
            className={styles.selectFiltro}
            value={filtroPlan}
            onChange={(e) => setFiltroPlan(e.target.value)}
            aria-label="Filtrar por plan"
          >
            <option value="TODOS">Todos los planes</option>
            {PLANES.map((p) => (
              <option key={p} value={p}>
                {ETIQUETAS_PLAN[p]}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.tablaWrapper}>
          {cargando ? (
            <div className={styles.estadoVacio}>Cargando clubes...</div>
          ) : clubesFiltrados.length === 0 ? (
            <div className={styles.estadoVacio}>
              No hay clubes que coincidan con los filtros seleccionados.
            </div>
          ) : (
            <table className={styles.tabla}>
              <thead>
                <tr>
                  <th>Club</th>
                  <th>Plan</th>
                  <th>Estado</th>
                  <th>Vencimiento</th>
                  <th>Colores</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {clubesFiltrados.map((item) => {
                  const planItem = item.plan || item.plan_saas;
                  const suspendido = item.estado_suscripcion === 'SUSPENDIDO';
                  const vencido = item.estado_suscripcion === 'VENCIDO';
                  const badgeClase = suspendido
                    ? styles.badgeSuspendido
                    : vencido
                    ? styles.badgeVencido
                    : styles.badgeActivo;

                  return (
                    <tr key={item.id}>
                      <td>
                        <div className={styles.clubNombre}>{item.nombre}</div>
                        <div className={styles.clubSlug}>
                          {item.slug} {item.prefijo_socio ? `(${item.prefijo_socio})` : ''}
                        </div>
                        {suspendido && item.motivo_suspension && (
                          <div className={styles.motivoTexto}>
                            Motivo: {item.motivo_suspension}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={styles.planPill}>
                          {ETIQUETAS_PLAN[planItem] || planItem}
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.estadoBadge} ${badgeClase}`}>
                          {item.estado_suscripcion}
                        </span>
                      </td>
                      <td>{item.vencimiento_membresia || '—'}</td>
                      <td>
                        <div className={styles.swatches}>
                          <span
                            className={styles.swatch}
                            style={{ backgroundColor: item.color_primario || '#0f172a' }}
                            title="Color primario"
                          />
                          <span
                            className={styles.swatch}
                            style={{ backgroundColor: item.color_secundario || '#334155' }}
                            title="Color secundario"
                          />
                          <span
                            className={styles.swatch}
                            style={{ backgroundColor: item.color_acento || '#0284c7' }}
                            title="Color acento"
                          />
                        </div>
                      </td>
                      <td>
                        <div className={styles.accionesFila}>
                          <button
                            type="button"
                            className={styles.btnSecundario}
                            onClick={() => abrirEditar(item)}
                          >
                            Editar
                          </button>

                          <button
                            type="button"
                            className={styles.btnActivar}
                            onClick={() => renovar30Dias(item)}
                            title="Extender vencimiento 30 días y activar"
                          >
                            +30d
                          </button>

                          <button
                            type="button"
                            className={
                              suspendido ? styles.btnActivar : styles.btnSuspender
                            }
                            onClick={() => toggleSuspension(item)}
                          >
                            {suspendido ? 'Reactivar' : 'Suspender'}
                          </button>

                          {confirmarEliminarId === item.id ? (
                            <button
                              type="button"
                              className={styles.btnConfirmarEliminar}
                              onClick={() => eliminarClub(item.id)}
                            >
                              Confirmar baja
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={styles.btnEliminar}
                              onClick={() => setConfirmarEliminarId(item.id)}
                            >
                              Eliminar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalAbierto && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label={form.id ? 'Editar club' : 'Nuevo club'}
        >
          <form className={styles.modalCard} onSubmit={guardarClub}>
            <h3 className={styles.modalTitulo}>
              {form.id ? 'Editar Club y Membresía' : 'Registrar Nuevo Club'}
            </h3>

            <div className={styles.formGrid}>
              <div className={styles.campo}>
                <label htmlFor="club-nombre" className={styles.label}>
                  Nombre del club
                </label>
                <input
                  id="club-nombre"
                  type="text"
                  className={styles.input}
                  value={form.nombre}
                  onChange={handleNombreChange}
                  placeholder="Ej: Club Atlético Sol"
                  required
                />
              </div>

              <div className={styles.campo}>
                <label htmlFor="club-slug" className={styles.label}>
                  Identificador (slug)
                </label>
                <input
                  id="club-slug"
                  type="text"
                  className={styles.input}
                  value={form.slug}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, slug: generarSlug(e.target.value) }))
                  }
                  placeholder="ej: club-sol"
                  required
                />
              </div>

              <div className={styles.campo}>
                <label htmlFor="club-plan" className={styles.label}>
                  Plan contratado
                </label>
                <select
                  id="club-plan"
                  className={styles.input}
                  value={form.plan}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, plan: e.target.value }))
                  }
                >
                  {PLANES.map((p) => (
                    <option key={p} value={p}>
                      {ETIQUETAS_PLAN[p]}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.campo}>
                <label htmlFor="club-estado" className={styles.label}>
                  Estado de membresía
                </label>
                <select
                  id="club-estado"
                  className={styles.input}
                  value={form.estado_suscripcion}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      estado_suscripcion: e.target.value,
                    }))
                  }
                >
                  {ESTADOS.map((est) => (
                    <option key={est} value={est}>
                      {est}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.campo}>
                <label htmlFor="club-vencimiento" className={styles.label}>
                  Vencimiento de membresía
                </label>
                <input
                  id="club-vencimiento"
                  type="date"
                  className={styles.input}
                  value={form.vencimiento_membresia}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      vencimiento_membresia: e.target.value,
                    }))
                  }
                />
              </div>

              <div className={styles.campoColores}>
                <label className={styles.label}>Colores institucionales</label>
                <div className={styles.colorInputs}>
                  <input
                    type="color"
                    value={form.color_primario}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        color_primario: e.target.value,
                      }))
                    }
                    title="Color primario"
                  />
                  <input
                    type="color"
                    value={form.color_secundario}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        color_secundario: e.target.value,
                      }))
                    }
                    title="Color secundario"
                  />
                  <input
                    type="color"
                    value={form.color_acento}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        color_acento: e.target.value,
                      }))
                    }
                    title="Color de acento"
                  />
                </div>
              </div>
            </div>

            {!form.id && (
              <div className={styles.formGrid} style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #e2e8f0' }}>
                <div className={styles.campo}>
                  <label htmlFor="admin-nombre" className={styles.label}>
                    Nombre Admin del Club (opcional)
                  </label>
                  <input
                    id="admin-nombre"
                    type="text"
                    className={styles.input}
                    value={form.admin_nombre}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, admin_nombre: e.target.value }))
                    }
                    placeholder="Ej: Juan Pérez"
                  />
                </div>

                <div className={styles.campo}>
                  <label htmlFor="admin-email" className={styles.label}>
                    Email Admin inicial
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    className={styles.input}
                    value={form.admin_email}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, admin_email: e.target.value }))
                    }
                    placeholder="admin@club.com"
                  />
                </div>

                <div className={styles.campo}>
                  <label htmlFor="admin-password" className={styles.label}>
                    Contraseña inicial
                  </label>
                  <input
                    id="admin-password"
                    type="password"
                    className={styles.input}
                    value={form.admin_password}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, admin_password: e.target.value }))
                    }
                    placeholder="Mínimo 6 caracteres"
                  />
                </div>
              </div>
            )}

            {form.estado_suscripcion === 'SUSPENDIDO' && (
              <div className={styles.campo} style={{ marginTop: '10px' }}>
                <label htmlFor="club-motivo" className={styles.label}>
                  Motivo de suspensión
                </label>
                <input
                  id="club-motivo"
                  type="text"
                  className={styles.input}
                  value={form.motivo_suspension}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      motivo_suspension: e.target.value,
                    }))
                  }
                  placeholder="Ej: Falta de pago de cuota mensual"
                />
              </div>
            )}

            <div className={styles.modalFooter}>
              <button
                type="button"
                className={styles.btnCancelar}
                onClick={() => setModalAbierto(false)}
                disabled={guardando}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={styles.btnPrimary}
                disabled={guardando}
              >
                {guardando ? 'Guardando...' : 'Guardar Club'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}