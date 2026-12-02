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

const CLUBES_INICIALES = [
  {
    id: 1,
    nombre: 'Club Atlético Norte',
    slug: 'club-norte',
    plan: 'BASICO',
    estado_suscripcion: 'ACTIVO',
    vencimiento_membresia: '2026-12-20',
    motivo_suspension: '',
    color_primario: '#0f172a',
    color_secundario: '#334155',
    color_acento: '#16a34a',
  },
  {
    id: 2,
    nombre: 'Deportivo Sur',
    slug: 'club-sur',
    plan: 'INTERMEDIO',
    estado_suscripcion: 'SUSPENDIDO',
    vencimiento_membresia: '2026-11-15',
    motivo_suspension: 'Falta de pago de membresía mensual',
    color_primario: '#1e3a8a',
    color_secundario: '#1d4ed8',
    color_acento: '#0ea5e9',
  },
  {
    id: 3,
    nombre: 'Polideportivo Central',
    slug: 'club-central',
    plan: 'AVANZADO',
    estado_suscripcion: 'ACTIVO',
    vencimiento_membresia: '2027-01-10',
    motivo_suspension: '',
    color_primario: '#4c1d95',
    color_secundario: '#6d28d9',
    color_acento: '#f59e0b',
  },
];

const FORM_VACIO = {
  id: null,
  nombre: '',
  slug: '',
  plan: 'INTERMEDIO',
  estado_suscripcion: 'ACTIVO',
  vencimiento_membresia: '',
  motivo_suspension: '',
  color_primario: '#0f172a',
  color_secundario: '#334155',
  color_acento: '#0284c7',
};

function generarSlug(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function leerClubesLocales() {
  if (typeof window === 'undefined') return CLUBES_INICIALES;
  try {
    const raw = window.localStorage.getItem('admin_clubes_lista');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // Usa datos iniciales si falla el parseo
  }
  return CLUBES_INICIALES;
}

export default function AdminClubes({
  club: clubProp = null,
  plan: planProp = null,
  onSolicitarUpgrade,
}) {
  const [clubes, setClubes] = useState(leerClubesLocales);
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
    '';

  const guardarLocal = useCallback((lista) => {
    setClubes(lista);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem('admin_clubes_lista', JSON.stringify(lista));
      } catch {
        // Ignora errores de cuota en localStorage
      }
    }
  }, []);

  const cargarClubes = useCallback(async () => {
    if (!apiUrl) return;
    setCargando(true);
    try {
      const token =
        typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
      const res = await fetch(`${apiUrl}/admin/clubes`, {
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      const lista = Array.isArray(data) ? data : data?.clubes;
      if (Array.isArray(lista) && lista.length > 0) {
        guardarLocal(lista);
      }
    } catch {
      // Mantiene la lista local si el endpoint aún no existe
    } finally {
      setCargando(false);
    }
  }, [apiUrl, guardarLocal]);

  useEffect(() => {
    cargarClubes();
  }, [cargarClubes]);

  const abrirNuevo = () => {
    setForm(FORM_VACIO);
    setModalAbierto(true);
    setFeedback(null);
  };

  const abrirEditar = (item) => {
    setForm({
      id: item.id,
      nombre: item.nombre || '',
      slug: item.slug || '',
      plan: item.plan || 'INTERMEDIO',
      estado_suscripcion: item.estado_suscripcion || 'ACTIVO',
      vencimiento_membresia: item.vencimiento_membresia
        ? String(item.vencimiento_membresia).slice(0, 10)
        : '',
      motivo_suspension: item.motivo_suspension || '',
      color_primario: item.color_primario || '#0f172a',
      color_secundario: item.color_secundario || '#334155',
      color_acento: item.color_acento || '#0284c7',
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
      if (apiUrl) {
        const token =
          typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
        const esEdicion = Boolean(form.id);
        const url = esEdicion
          ? `${apiUrl}/admin/clubes/${form.id}`
          : `${apiUrl}/admin/clubes`;

        const res = await fetch(url, {
          method: esEdicion ? 'PUT' : 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const guardado = await res.json().catch(() => null);
          const itemFinal = guardado?.club || guardado || payload;
          const actualizada = esEdicion
            ? clubes.map((c) => (c.id === form.id ? { ...c, ...itemFinal } : c))
            : [...clubes, { ...itemFinal, id: itemFinal.id ?? Date.now() }];
          guardarLocal(actualizada);
          setModalAbierto(false);
          setFeedback({
            tipo: 'ok',
            texto: esEdicion ? 'Club actualizado correctamente.' : 'Club creado correctamente.',
          });
          return;
        }
      }

      const actualizada = form.id
        ? clubes.map((c) => (c.id === form.id ? { ...c, ...payload } : c))
        : [...clubes, { ...payload, id: Date.now() }];

      guardarLocal(actualizada);
      setModalAbierto(false);
      setFeedback({
        tipo: 'ok',
        texto: form.id
          ? 'Club actualizado (guardado en sesión/local).'
          : 'Club agregado (guardado en sesión/local).',
      });
    } finally {
      setGuardando(false);
    }
  };

  const toggleSuspension = async (item) => {
    const suspender = item.estado_suscripcion !== 'SUSPENDIDO';
    const nuevoEstado = suspender ? 'SUSPENDIDO' : 'ACTIVO';
    const motivo = suspender
      ? item.motivo_suspension || 'Falta de pago de membresía'
      : '';

    if (apiUrl) {
      try {
        const token =
          typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
        await fetch(`${apiUrl}/admin/clubes/${item.id}/estado`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            estado_suscripcion: nuevoEstado,
            motivo_suspension: motivo,
          }),
        });
      } catch {
        // Continúa actualizando estado local
      }
    }

    const actualizada = clubes.map((c) =>
      c.id === item.id
        ? { ...c, estado_suscripcion: nuevoEstado, motivo_suspension: motivo }
        : c
    );
    guardarLocal(actualizada);
    setFeedback({
      tipo: 'ok',
      texto: suspender
        ? `Servicio suspendido para ${item.nombre} por falta de pago.`
        : `Servicio reactivado para ${item.nombre}.`,
    });
  };

  const eliminarClub = async (id) => {
    if (apiUrl) {
      try {
        const token =
          typeof window !== 'undefined' ? window.localStorage.getItem('token') || '' : '';
        await fetch(`${apiUrl}/admin/clubes/${id}`, {
          method: 'DELETE',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });
      } catch {
        // Continúa eliminando localmente
      }
    }

    const actualizada = clubes.filter((c) => c.id !== id);
    guardarLocal(actualizada);
    setConfirmarEliminarId(null);
    setFeedback({ tipo: 'ok', texto: 'Club eliminado del listado.' });
  };

  const clubesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return clubes.filter((item) => {
      const coincideTexto =
        !q ||
        String(item.nombre || '').toLowerCase().includes(q) ||
        String(item.slug || '').toLowerCase().includes(q);
      const coincideEstado =
        filtroEstado === 'TODOS' || item.estado_suscripcion === filtroEstado;
      const coincidePlan = filtroPlan === 'TODOS' || item.plan === filtroPlan;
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
        club={clubProp}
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
            <span className={styles.kpiLabel}>Suspendidos (falta de pago)</span>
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
                        <div className={styles.clubSlug}>{item.slug}</div>
                        {suspendido && item.motivo_suspension && (
                          <div className={styles.motivoTexto}>
                            Motivo: {item.motivo_suspension}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={styles.planPill}>
                          {ETIQUETAS_PLAN[item.plan] || item.plan}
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

            {form.estado_suscripcion === 'SUSPENDIDO' && (
              <div className={styles.campo}>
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
}cxx